'use server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

type Row = Record<string, unknown>;

async function session() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in');
  return { supabase, user };
}

/** Fetch the user's notifications, ordered newest first. */
export async function getNotifications(opts: { limit?: number; unreadOnly?: boolean; priority?: 'action' | 'info' } = {}) {
  const { supabase } = await session();
  let q = supabase
    .from('notifications')
    .select('id, type, priority, title, body, module, record_id, record_ref, actor_id, read_at, actioned_at, created_at, profiles!notifications_actor_id_fkey(full_name)')
    .order('created_at', { ascending: false })
    .limit(opts.limit ?? 50);
  if (opts.unreadOnly) q = q.is('read_at', null);
  if (opts.priority) q = q.eq('priority', opts.priority);
  const { data, error } = await q;
  if (error) { console.error('notifications fetch error', error); return []; }
  return (data ?? []) as unknown as (Row & { profiles: { full_name: string } | null })[];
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
  revalidatePath('/notifications');
}

/** Mark all unread notifications as read. */
export async function markAllRead() {
  const { supabase } = await session();
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null);
  revalidatePath('/notifications');
}
