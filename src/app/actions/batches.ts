'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import type { FormState } from './public';
import { batchEvent } from '@/lib/notify-config';
import { sendEvent, markActioned } from '@/lib/notify-send';

const fail = (message: string): FormState => ({ status: 'error', message });
const UUID = z.string().uuid();
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date');

function friendly(e: { code?: string; message: string }): string {
  if (e.code === 'P0001') return e.message; // our own database rules, written to be read by people
  console.error('database error', e.code);
  if (e.code === '42P01' || e.code === '42883' || e.code === '42703') return 'The database needs updating before this step can be recorded. Tell the administrator.';
  if (e.code === '42501') return 'You do not have permission to do that.';
  return 'Something went wrong and nothing was saved. Please try again.';
}

type Step = Parameters<typeof batchEvent>[0];

/** Tell the right people about a batch step. Never blocks or fails the step itself. */
async function announce(sb: Awaited<ReturnType<typeof createClient>>, step: Step, batchId: string, actor: string, detail?: string) {
  const { data } = await sb.from('nursery_batches').select('*').eq('id', batchId).maybeSingle();
  if (!data) return;
  const row = data as Record<string, unknown>;
  if (step === 'production-approved' || step === 'production-returned') await markActioned(sb, 'batches', batchId);
  const reached: Partial<Record<Step, string>> = { sown: 'sowing', germinated: 'germinating', potted: 'growing', 'production-approved': 'ready' };
  if (reached[step]) await sb.rpc('close_assignments_for', { p_module: 'batches', p_record_id: batchId, p_status: reached[step] }).then(({ error: ae }) => { if (ae) console.error('close assignments error', ae.code); });
  await sendEvent(sb, batchEvent(step, String(row.reference ?? ''), batchId, actor, detail), row);
}

async function run(batch: unknown, fn: string, args: Record<string, unknown>, done: string, step?: Step): Promise<FormState> {
  const id = UUID.safeParse(batch);
  if (!id.success) return fail('That batch could not be found.');
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return fail('Please sign in again.');
  const { error } = await sb.rpc(fn, { p_batch_id: id.data, ...args });
  if (error) return fail(friendly(error));
  if (step) await announce(sb, step, id.data, user.id);
  revalidatePath('/production/batches'); revalidatePath(`/production/batches/${id.data}`);
  return { status: 'success', message: done };
}

const count = (label: string, min: number) => z.coerce.number({ error: `Enter ${label}` }).int('Use a whole number').min(min, min > 0 ? `Enter ${label}` : 'Cannot be negative');

export async function recordSowing(_p: FormState, fd: FormData): Promise<FormState> {
  const c = count('how many seeds were sown', 1).safeParse(fd.get('count')); const d = DATE.safeParse(fd.get('date'));
  if (!c.success) return fail(c.error.issues[0]?.message ?? 'Check the number of seeds.');
  if (!d.success) return fail('Enter the date the seed was sown.');
  return run(fd.get('batch'), 'sow_batch', { p_seeds: c.data, p_on: d.data }, 'Sowing recorded.', 'sown');
}
export async function recordGermination(_p: FormState, fd: FormData): Promise<FormState> {
  const c = count('how many seeds germinated (0 if none)', 0).safeParse(fd.get('count')); const d = DATE.safeParse(fd.get('date'));
  if (!c.success) return fail(c.error.issues[0]?.message ?? 'Check the number germinated.');
  if (!d.success) return fail('Enter the date you counted.');
  return run(fd.get('batch'), 'record_germination', { p_count: c.data, p_on: d.data }, 'Germination recorded.', 'germinated');
}
export async function recordPotting(_p: FormState, fd: FormData): Promise<FormState> {
  const c = count('how many seedlings were potted', 1).safeParse(fd.get('count')); const d = DATE.safeParse(fd.get('date'));
  if (!c.success) return fail(c.error.issues[0]?.message ?? 'Check the number potted.');
  if (!d.success) return fail('Enter the date they were potted.');
  return run(fd.get('batch'), 'record_potting', { p_count: c.data, p_on: d.data }, 'Potting recorded.', 'potted');
}
export async function reportReady(_p: FormState, fd: FormData): Promise<FormState> {
  const c = count('how many seedlings are ready', 1).safeParse(fd.get('count'));
  if (!c.success) return fail(c.error.issues[0]?.message ?? 'Check the number ready.');
  return run(fd.get('batch'), 'submit_production_report', { p_quantity: c.data }, 'Sent for review. It becomes stock once a coordinator approves it.', 'production-submitted');
}
export async function recordLoss(_p: FormState, fd: FormData): Promise<FormState> {
  const c = count('how many seedlings were lost', 1).safeParse(fd.get('count'));
  if (!c.success) return fail(c.error.issues[0]?.message ?? 'Check the number lost.');
  const note = String(fd.get('note') ?? '').trim().slice(0, 500);
  return run(fd.get('batch'), 'record_batch_loss', { p_quantity: c.data, p_from_stock: fd.get('where') === 'stock', p_notes: note || null }, 'Loss recorded.');
}
export async function reviewReport(_p: FormState, fd: FormData): Promise<FormState> {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return fail('Please sign in again.');
  const id = UUID.safeParse(fd.get('batch'));
  if (!id.success) return fail('That batch could not be found.');
  const note = String(fd.get('note') ?? '').trim().slice(0, 1000);
  const approve = fd.get('decision') === 'approve';
  if (!approve && note.length < 3) return fail('Please say what needs correcting.');
  const { error } = approve
    ? await sb.rpc('approve_batch_production', { p_batch_id: id.data, p_reviewer: user.id, p_notes: note || null })
    : await sb.rpc('return_batch_production', { p_batch_id: id.data, p_reviewer: user.id, p_notes: note });
  if (error) return fail(friendly(error));
  await announce(sb, approve ? 'production-approved' : 'production-returned', id.data, user.id, !approve ? note : undefined);
  revalidatePath('/production/batches'); revalidatePath(`/production/batches/${id.data}`);
  return { status: 'success', message: approve ? 'Approved. The seedlings are now in stock.' : 'Returned to the nursery for correction.' };
}
