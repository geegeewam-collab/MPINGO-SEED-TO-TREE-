'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { ROUTE } from '@/lib/notify-config';
import type { FormState } from './public';

const fail = (message: string): FormState => ({ status: 'error', message });
function friendly(e: { code?: string; message: string }): string {
  console.error('notification settings error', e.code);
  if (e.code === 'P0001' || e.code === '42501') return e.message === 'Not authorised' ? 'Only an administrator can change this.' : e.message;
  if (e.code === '42883' || e.code === 'PGRST202' || e.code === '42P01' || e.code === 'PGRST205') return 'This needs a database update first (migration 0037 or 0038). Tell whoever runs the database.';
  return 'That could not be saved. Please try again.';
}

/** Tick or untick a role for one kind of notification. */
export async function setRoute(eventType: string, role: string, enabled: boolean): Promise<FormState> {
  if (!(eventType in ROUTE)) return fail('Unknown notification.');
  if (role !== 'coordinator' && role !== 'verifier') return fail('That role cannot be changed.');
  const sb = await createClient();
  const { error } = await sb.rpc('set_notification_route', { p_type: eventType, p_role: role, p_enabled: enabled });
  if (error) return fail(friendly(error));
  revalidatePath('/admin/notifications');
  return { status: 'success', message: 'Saved.' };
}

export async function resetRoutes(): Promise<void> {
  const sb = await createClient();
  const { error } = await sb.rpc('reset_notification_routes');
  if (error) console.error('reset routes error', error.code);
  revalidatePath('/admin/notifications');
}

const KEYS = ['germination_report_days', 'delivery_unconfirmed_days', 'request_waiting_days', 'survival_check_days', 'nudge_days'] as const;

export async function saveReminderDays(_prev: FormState, formData: FormData): Promise<FormState> {
  const sb = await createClient();
  for (const key of KEYS) {
    const v = z.coerce.number().int().min(1).max(365).safeParse(formData.get(key));
    if (!v.success) return fail('Each reminder needs a whole number of days between 1 and 365.');
    const { error } = await sb.rpc('set_reminder_days', { p_key: key, p_days: v.data });
    if (error) return fail(friendly(error));
  }
  revalidatePath('/admin/notifications');
  return { status: 'success', message: 'Reminder timings saved.' };
}

export async function runRemindersNow(_prev: FormState): Promise<FormState> {
  const sb = await createClient();
  const { data, error } = await sb.rpc('run_reminders_now');
  if (error) return fail(friendly(error));
  const n = Number(data ?? 0);
  return { status: 'success', message: n === 0 ? 'Nothing is overdue right now. No reminders were sent.' : `${n} ${n === 1 ? 'reminder was' : 'reminders were'} sent.` };
}
