import type { SupabaseClient } from '@supabase/supabase-js';
import { recipientRoles, isNurseryTargeted, staffPriority, type NotifyEvent } from './notify-config';

type Row = Record<string, unknown>;

/** The one operator responsible for the nursery this record belongs to, if any. */
async function operatorFor(sb: SupabaseClient, slug: string, row: Row): Promise<string | null> {
  const nurseryOf = async (id: unknown) => {
    if (!id) return null;
    const { data } = await sb.from('nurseries').select('responsible_operator').eq('id', String(id)).maybeSingle();
    return data?.responsible_operator ? String(data.responsible_operator) : null;
  };
  if (slug === 'nurseries') return row.responsible_operator ? String(row.responsible_operator) : null;
  if (slug === 'allocations' || slug === 'batches') return nurseryOf(row.nursery_id);
  if (slug === 'distributions' && row.source_batch_id) {
    const { data } = await sb.from('nursery_batches').select('nursery_id').eq('id', String(row.source_batch_id)).maybeSingle();
    return nurseryOf(data?.nursery_id);
  }
  return null;
}

/** Writes an event to the staff roles that should see it, plus the one nursery operator it concerns. Never throws. */
export async function sendEvent(sb: SupabaseClient, evt: NotifyEvent, row: Row): Promise<void> {
  try {
    const base = { p_type: evt.type, p_priority: evt.priority, p_title: evt.title, p_body: evt.body, p_module: evt.module, p_record_id: evt.recordId, p_record_ref: evt.recordRef, p_actor_id: evt.actorId };
    const roles = recipientRoles(evt.type);
    if (roles.length > 0) {
      const { error } = await sb.rpc('create_role_notifications', { ...base, p_priority: staffPriority(evt), p_roles: roles });
      if (error) console.error('notify error', error.code);
    }
    if (isNurseryTargeted(evt.type)) {
      const op = await operatorFor(sb, evt.module, row);
      if (op) {
        const { error } = await sb.rpc('create_user_notifications', { ...base, p_user_ids: [op] });
        if (error) console.error('notify error', error.code);
      }
    }
  } catch (e) {
    console.error('notify failed', e);
  }
}

/** Tells specific people (for example the person who made a record). Never throws. */
export async function sendToUsers(sb: SupabaseClient, evt: NotifyEvent, userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;
  try {
    const { error } = await sb.rpc('create_user_notifications', {
      p_type: evt.type, p_priority: evt.priority, p_title: evt.title, p_body: evt.body, p_module: evt.module,
      p_record_id: evt.recordId, p_record_ref: evt.recordRef, p_actor_id: evt.actorId, p_user_ids: userIds,
    });
    if (error) console.error('notify error', error.code);
  } catch (e) { console.error('notify failed', e); }
}

export async function markActioned(sb: SupabaseClient, module: string, recordId: string): Promise<void> {
  const { error } = await sb.rpc('mark_notifications_actioned', { p_record_id: recordId, p_module: module });
  if (error) console.error('mark actioned error', error.code);
}
