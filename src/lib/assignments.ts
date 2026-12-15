import type { SupabaseClient } from '@supabase/supabase-js';
import { getModule } from './modules';
import type { AssignmentView } from '@/components/modules/AssignPanel';

type Row = Record<string, unknown>;

export interface AssignmentRow extends AssignmentView { module: string; recordId: string; recordRef: string; status: string; href: string | null; moduleTitle: string; assigneeId: string }

/** Loads assignments (newest first) with names, shaped for display. `today` is YYYY-MM-DD. */
export async function loadAssignments(
  sb: SupabaseClient, me: { id: string; role: string }, today: string,
  filter: { module?: string; recordId?: string; assigneeId?: string; openOnly?: boolean; limit?: number } = {},
): Promise<AssignmentRow[]> {
  let q = sb.from('assignments').select('*').order('created_at', { ascending: false }).limit(filter.limit ?? 200);
  if (filter.module) q = q.eq('module', filter.module);
  if (filter.recordId) q = q.eq('record_id', filter.recordId);
  if (filter.assigneeId) q = q.eq('assignee_id', filter.assigneeId);
  if (filter.openOnly) q = q.eq('status', 'open');
  const { data, error } = await q;
  if (error) { console.error('assignments error', error.code); return []; }
  const rows = (data ?? []) as Row[];
  const ids = Array.from(new Set(rows.flatMap((r) => [r.assignee_id, r.assigned_by]).filter((v): v is string => typeof v === 'string')));
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data: n } = await sb.rpc('person_names', { p_ids: ids });
    for (const p of (n ?? []) as { id: string; name: string }[]) names.set(p.id, p.name);
  }
  return rows.map((r) => {
    const mod = getModule(String(r.module));
    const open = r.status === 'open';
    const due = r.due_on ? String(r.due_on) : null;
    const isAdmin = me.role === 'admin';
    return {
      id: String(r.id), module: String(r.module), recordId: String(r.record_id), recordRef: String(r.record_ref ?? ''), status: String(r.status),
      instruction: String(r.instruction), assigneeId: String(r.assignee_id),
      assigneeName: r.assignee_id === me.id ? 'you' : names.get(String(r.assignee_id)) ?? 'someone',
      assignedByName: r.assigned_by ? (r.assigned_by === me.id ? 'you' : names.get(String(r.assigned_by)) ?? null) : null,
      due, overdue: open && !!due && due < today,
      untilLabel: r.target_status ? String(r.target_status).replace(/_/g, ' ') : null,
      canFinish: open && (r.assignee_id === me.id || r.assigned_by === me.id || isAdmin),
      canWithdraw: open && (r.assigned_by === me.id || isAdmin),
      href: mod ? `${mod.basePath}/${String(r.record_id)}` : null, moduleTitle: mod?.title ?? String(r.module),
    };
  });
}
