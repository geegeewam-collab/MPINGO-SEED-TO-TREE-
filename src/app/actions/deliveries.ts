'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import type { FormState } from './public';
import { sendEvent } from '@/lib/notify-send';

const fail = (message: string): FormState => ({ status: 'error', message });
const UUID = z.string().uuid();

function friendly(e: { code?: string; message: string }): string {
  if (e.code === 'P0001') return e.message; // our own database rules, written to be read by people
  console.error('database error', e.code);
  if (e.code === '42P01' || e.code === '42883') return 'The database needs updating before deliveries can be recorded. Tell the administrator.';
  if (e.code === '42501') return 'You do not have permission to do that.';
  return 'Something went wrong and nothing was saved. Please try again.';
}

export async function recordDispatch(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = UUID.safeParse(formData.get('distribution_id'));
  const qty = z.coerce.number().int().min(1, 'Enter how many seedlings are leaving the nursery').safeParse(formData.get('quantity'));
  if (!id.success) return fail('That distribution could not be found.');
  if (!qty.success) return fail(qty.error.issues[0]?.message ?? 'Enter a whole number of seedlings.');
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return fail('Please sign in again.');
  const { error } = await sb.rpc('dispatch_delivery', { p_distribution_id: id.data, p_quantity: qty.data });
  if (error) return fail(friendly(error));
  const { data: dist } = await sb.from('distributions').select('*').eq('id', id.data).maybeSingle();
  const ref = String((dist as Record<string, unknown> | null)?.reference ?? '');
  await sendEvent(sb, {
    type: 'distribution.dispatched', priority: 'info', module: 'distributions', recordId: id.data, recordRef: ref, actorId: user.id,
    title: `${ref || 'Distribution'}: ${qty.data.toLocaleString('en-GB')} seedlings dispatched`, body: 'Seedlings left the nursery. Waiting for the recipient to confirm they arrived.',
  }, (dist ?? {}) as Record<string, unknown>);
  revalidatePath('/production/distributions'); revalidatePath(`/production/distributions/${id.data}`);
  return { status: 'success', message: `${qty.data.toLocaleString('en-GB')} seedlings dispatched. Stock was deducted.` };
}

export async function confirmDelivery(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = UUID.safeParse(formData.get('delivery_id'));
  const dist = UUID.safeParse(formData.get('distribution_id'));
  const qty = z.coerce.number().int().min(0, 'Enter how many seedlings arrived').safeParse(formData.get('quantity_received'));
  if (!id.success || !dist.success) return fail('That delivery could not be found.');
  if (!qty.success) return fail(qty.error.issues[0]?.message ?? 'Enter a whole number of seedlings.');
  const note = String(formData.get('note') ?? '').trim().slice(0, 500);
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return fail('Please sign in again.');
  const { error } = await sb.rpc('confirm_delivery', { p_delivery_id: id.data, p_quantity_received: qty.data, p_note: note || null });
  if (error) return fail(friendly(error));
  revalidatePath('/production/distributions'); revalidatePath(`/production/distributions/${dist.data}`); revalidatePath('/portal', 'layout');
  return { status: 'success', message: 'Delivery confirmed.' };
}
