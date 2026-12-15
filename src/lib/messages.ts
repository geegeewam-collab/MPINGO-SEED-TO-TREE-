import type { SupabaseClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;

export interface MessageView {
  id: string; body: string; mine: boolean; senderName: string; at: string;
  /** Names of other people who have opened the thread since this was sent. Only filled for your own messages. */
  seenBy: string[];
}

export const TEAM_NAME = 'MRI team';

/**
 * Loads a thread's messages with sender names and read receipts.
 * `asPartner` hides staff names behind "MRI team": an outside partner talks to the team, not to named individuals.
 */
export async function loadMessages(sb: SupabaseClient, threadId: string, meId: string, asPartner = false): Promise<MessageView[]> {
  const [{ data: msgs, error }, { data: reads }] = await Promise.all([
    sb.from('messages').select('id, body, sender_id, created_at').eq('thread_id', threadId).order('created_at', { ascending: true }).limit(500),
    sb.from('thread_reads').select('user_id, last_read_at').eq('thread_id', threadId),
  ]);
  if (error) { console.error('messages error', error.code); return []; }
  const rows = (msgs ?? []) as Row[];
  const readRows = ((reads ?? []) as Row[]).filter((r) => r.user_id !== meId);
  const ids = Array.from(new Set([...rows.map((r) => r.sender_id), ...readRows.map((r) => r.user_id)].filter((v): v is string => typeof v === 'string')));
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data } = await sb.rpc('person_names', { p_ids: ids });
    for (const p of (data ?? []) as { id: string; name: string }[]) names.set(p.id, p.name);
  }
  return rows.map((r) => {
    const at = String(r.created_at);
    const mine = r.sender_id === meId;
    const seenBy = mine
      ? readRows.filter((x) => String(x.last_read_at) >= at).map((x) => (asPartner ? TEAM_NAME : names.get(String(x.user_id)) ?? 'someone'))
      : [];
    return {
      id: String(r.id), body: String(r.body), mine, at, seenBy: Array.from(new Set(seenBy)),
      senderName: mine ? 'You' : asPartner ? TEAM_NAME : names.get(String(r.sender_id)) ?? 'Someone',
    };
  });
}

/** "just now", "5 min ago", "3 h ago", or a date. */
export function ago(iso: string, now = new Date()): string {
  const mins = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Short preview of a message for lists. */
export function snippet(body: string, max = 90): string {
  const one = body.replace(/\s+/g, ' ').trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}
