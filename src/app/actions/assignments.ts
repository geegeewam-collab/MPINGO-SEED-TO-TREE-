'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getModule } from '@/lib/modules';
import type { FormState } from './public';

const fail = (message: string, fieldErrors?: Record<string, string>): FormState => ({ status: 'error', message, fieldErrors });
const UUID = z.string().uuid();

function friendly(e: { code?: string; message: string }): string {
  if (e.code === 'P0001') return e.message;
  console.error('assignment error', e.code);
  if (e.code === '42883' || e.code === 'PGRST202' || e.code === '42P01') return 'The database needs updating before work can be assigned. Tell the administrator.';
  return 'Something went wrong and nothing was saved. Please try again.';
}

export interface Person { id: string; full_name: string | null; email: string | null; role: string }

/** People who can be given work. Only admin and coordinator are allowed to ask. */
export async function listAssignable(): Promise<Person[]> {
  const sb = await createClient();
  const { data, error } = await sb.rpc('assignable_people');
  if (error) { console.error('assignable_people error', error.code); return []; }
  return (data ?? []) as Person[];
}

export async function assignRecord(_prev: FormState, formData: FormData): Promise<FormState> {
  const slug = String(formData.get('slug') ?? '');
  const def = getModule(slug);
  const record = UUID.safeParse(formData.get('record_id'));
  const assignee = UUID.safeParse(formData.get('assignee'));
  const instruction = String(formData.get('instruction') ?? '').trim().slice(0, 500);
  const due = String(formData.get('due_on') ?? '').trim();
  const target = String(formData.get('target_status') ?? '').trim();
  if (!def || !record.success) return fail('That record could not be found.');
  const errors: Record<string, string> = {};
  if (!assignee.success) errors.assignee = 'Choose who this is for';
  if (instruction.length < 3) errors.instruction = 'Say what needs doing';
  if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) errors.due_on = 'Enter a valid date';
  if (target && !(def.transitions ?? []).some((t) => t.to === target)) errors.target_status = 'Choose one of the listed statuses';
  if (Object.keys(errors).length) return fail('Please check the highlighted fields.', errors);

  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return fail('Please sign in again.');
  const { data: row } = await sb.from(def.table).select('*').eq('id', record.data).maybeSingle();
  if (!row) return fail('That record could not be found, or you cannot see it.');
  const r = row as Record<string, unknown>;
  const ref = String(r.reference ?? r.title ?? r.full_name ?? r.requester_name ?? '');
  const { error } = await sb.rpc('assign_record', {
    p_module: slug, p_record_id: record.data, p_record_ref: ref, p_instruction: instruction,
    p_assignee: assignee.data, p_due: due || null, p_target_status: target || null,
  });
  if (error) return fail(friendly(error));
  revalidatePath(`${def.basePath}/${record.data}`); revalidatePath('/assignments');
  return { status: 'success', message: 'Assigned. They have been notified.' };
}

async function change(fn: 'complete_assignment' | 'cancel_assignment', id: string, done: string): Promise<FormState> {
  const parsed = UUID.safeParse(id);
  if (!parsed.success) return fail('That assignment could not be found.');
  const sb = await createClient();
  const { error } = await sb.rpc(fn, { p_id: parsed.data });
  if (error) return fail(friendly(error));
  revalidatePath('/', 'layout'); // the record page and the assignments page both show it
  return { status: 'success', message: done };
}

export async function completeAssignment(id: string): Promise<FormState> { return change('complete_assignment', id, 'Marked as done.'); }
export async function cancelAssignment(id: string): Promise<FormState> { return change('cancel_assignment', id, 'Withdrawn.'); }
