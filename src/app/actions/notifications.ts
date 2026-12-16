'use server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

type Row = Record<string, unknown>;
export type NotificationRow = Row & { actorName: string | null };

async function session() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in');
  return { supabase, user };
}

/** Fetch the user's notifications, newest first. `failed` is true when they could not be loaded, so the page can say so. */
export async function getNotifications(opts: { limit?: number } = {}): Promise<{ rows: NotificationRow[]; failed: boolean }> {
  const { supabase } = await session();
  const { data, error } = await supabase
    .from('notifications')
    .select('id, type, priority, title, body, module, record_id, record_ref, actor_id, read_at, actioned_at, created_at')
    .order('created_at', { ascending: false })
    .limit(opts.limit ?? 50);
  if (error) { console.error('notifications fetch error', error.code, error.message); return { rows: [], failed: true }; }
  const rows = (data ?? []) as Row[];
  // Names are looked up separately so a missing link or a hidden profile can never hide the notice itself.
  const ids = Array.from(new Set(rows.map((r) => r.actor_id).filter((v): v is string => typeof v === 'string')));
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data: ps } = await supabase.from('profiles').select('id, full_name').in('id', ids);
    for (const p of (ps ?? []) as Row[]) if (p.full_name) names.set(String(p.id), String(p.full_name));
  }
  return { rows: rows.map((r) => ({ ...r, actorName: typeof r.actor_id === 'string' ? names.get(r.actor_id) ?? null : null })), failed: false };
}

/** Get the count of unread notifications (for the badge). */
export async function getUnreadCount(): Promise<number> {
  const { supabase } = await session();
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  if (error) { console.error('unread count error', error); return 0; }
  return count ?? 0;
}

/** Mark one or more notifications as read. */
export async function markRead(ids: string[]) {
  if (ids.length === 0) return;
  const { supabase } = await session();
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids)
    .is('read_at', null);
  revalidatePath('/notifications'); revalidatePath('/portal', 'layout');
}

/** Mark all unread notifications as read. */
export async function markAllRead() {
  const { supabase } = await session();
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null);
  revalidatePath('/notifications'); revalidatePath('/portal', 'layout');
}


/** Turns the daily summary email on or off for the signed-in person. */
export async function setEmailDigest(on: boolean): Promise<{ ok: boolean }> {
  const sb = await createClient();
  const { error } = await sb.rpc('set_email_digest', { p_on: on });
  if (error) console.error('email digest setting error', error.code);
  return { ok: !error };
}
