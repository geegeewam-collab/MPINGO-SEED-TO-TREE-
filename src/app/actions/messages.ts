'use server';
import { createHash } from 'node:crypto';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getModule } from '@/lib/modules';
import { loadMessages, snippet, type MessageView } from '@/lib/messages';
import type { FormState } from './public';

const UUID = z.string().uuid();
const fail = (message: string): FormState => ({ status: 'error', message });
type Db = Awaited<ReturnType<typeof createClient>>;

function friendly(e: { code?: string; message: string }): string {
  console.error('message error', e.code);
  if (e.code === '42P01' || e.code === '42883' || e.code === 'PGRST202' || e.code === 'PGRST205') return 'Messaging needs a database update first. Tell the administrator.';
  if (e.code === '42501') return 'You are not allowed to write in this conversation.';
  return 'The message could not be sent. Nothing was saved, so please try again.';
}

async function me(sb: Db) {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data: p } = await sb.from('profiles').select('full_name, email, role').eq('id', user.id).maybeSingle();
  return { id: user.id, name: (p?.full_name as string | null) || (p?.email as string | null) || 'Someone', role: String(p?.role ?? 'pending') };
}

/** Finds the conversation, or creates it. Returns its id. */
async function findOrCreate(sb: Db, shape: { kind: 'record'; module: string; recordId: string; ref: string } | { kind: 'dm'; a: string; b: string } | { kind: 'portal'; partnerId: string }): Promise<{ id: string; created: boolean } | null> {
  if (shape.kind === 'record') {
    const { data: found } = await sb.from('threads').select('id').eq('kind', 'record').eq('module', shape.module).eq('record_id', shape.recordId).maybeSingle();
    if (found) return { id: String(found.id), created: false };
    const { data, error } = await sb.from('threads').insert({ kind: 'record', module: shape.module, record_id: shape.recordId, record_ref: shape.ref.slice(0, 100) }).select('id').single();
    if (error) {
      // Someone else may have created it a moment ago.
      const { data: again } = await sb.from('threads').select('id').eq('kind', 'record').eq('module', shape.module).eq('record_id', shape.recordId).maybeSingle();
      return again ? { id: String(again.id), created: false } : null;
    }
    return { id: String(data.id), created: true };
  }
  if (shape.kind === 'dm') {
    const [a, b] = shape.a < shape.b ? [shape.a, shape.b] : [shape.b, shape.a];
    const { data: found } = await sb.from('threads').select('id').eq('kind', 'dm').eq('user_a', a).eq('user_b', b).maybeSingle();
    if (found) return { id: String(found.id), created: false };
    const { data, error } = await sb.from('threads').insert({ kind: 'dm', user_a: a, user_b: b }).select('id').single();
    if (error) {
      const { data: again } = await sb.from('threads').select('id').eq('kind', 'dm').eq('user_a', a).eq('user_b', b).maybeSingle();
      return again ? { id: String(again.id), created: false } : null;
    }
    return { id: String(data.id), created: true };
  }
  const { data: found } = await sb.from('threads').select('id').eq('kind', 'portal').eq('partner_id', shape.partnerId).maybeSingle();
  if (found) return { id: String(found.id), created: false };
  const { data, error } = await sb.from('threads').insert({ kind: 'portal', partner_id: shape.partnerId }).select('id').single();
  if (error) {
    const { data: again } = await sb.from('threads').select('id').eq('kind', 'portal').eq('partner_id', shape.partnerId).maybeSingle();
    return again ? { id: String(again.id), created: false } : null;
  }
  return { id: String(data.id), created: true };
}

/** At most 60 messages an hour per person. The key is a salted hash, never the person's id itself. */
async function withinLimit(sb: Db, userId: string): Promise<boolean> {
  const key = createHash('sha256').update(userId + (process.env.THROTTLE_SALT ?? 'mpingo')).digest('hex');
  const { data, error } = await sb.rpc('allow_submission', { p_key: key, p_kind: 'message', p_limit: 60, p_window: '1 hour' });
  if (error) return true;
  return data !== false;
}

async function notify(sb: Db, args: { type: string; priority: 'action' | 'info'; title: string; body: string; module: string; recordId: string; ref: string; actor: string; roles?: string[]; users?: string[] }) {
  const base = { p_type: args.type, p_priority: args.priority, p_title: args.title, p_body: args.body, p_module: args.module, p_record_id: args.recordId, p_record_ref: args.ref, p_actor_id: args.actor };
  try {
    if (args.roles?.length) { const { error } = await sb.rpc('create_role_notifications', { ...base, p_roles: args.roles }); if (error) console.error('notify error', error.code); }
    if (args.users?.length) { const { error } = await sb.rpc('create_user_notifications', { ...base, p_user_ids: args.users }); if (error) console.error('notify error', error.code); }
  } catch (e) { console.error('notify failed', e); }
}

/**
 * Sends a message. The form says where it goes: an existing conversation (thread_id), a record's thread
 * (module + record_id), a person (dm_with), or the MRI team from an outside partner (portal=1).
 */
export async function sendMessage(_prev: FormState, formData: FormData): Promise<FormState> {
  const body = String(formData.get('body') ?? '').trim();
  if (body.length < 1) return fail('Write a message first.');
  if (body.length > 2000) return fail('Keep messages under 2,000 characters.');
  const sb = await createClient();
  const who = await me(sb);
  if (!who || who.role === 'pending') return fail('Please sign in again.');
  if (!(await withinLimit(sb, who.id))) return fail('You are sending messages very quickly. Please wait a little and try again.');

  const threadIdIn = UUID.safeParse(formData.get('thread_id'));
  const slug = String(formData.get('module') ?? '');
  const recordIn = UUID.safeParse(formData.get('record_id'));
  const dmWith = UUID.safeParse(formData.get('dm_with'));
  const partnerIn = UUID.safeParse(formData.get('partner_id'));
  const toTeam = formData.get('portal') === '1';

  let thread: { id: string; created: boolean } | null = null;
  let recordRef = '';
  if (threadIdIn.success) thread = { id: threadIdIn.data, created: false };
  else if (slug && recordIn.success) {
    const def = getModule(slug);
    if (!def) return fail('That record could not be found.');
    const { data: row } = await sb.from(def.table).select('*').eq('id', recordIn.data).maybeSingle();
    if (!row) return fail('That record could not be found, or you cannot see it.');
    const r = row as Record<string, unknown>;
    recordRef = String(r.reference ?? r.title ?? r.full_name ?? r.requester_name ?? '');
    thread = await findOrCreate(sb, { kind: 'record', module: slug, recordId: recordIn.data, ref: recordRef });
  } else if (dmWith.success) {
    if (dmWith.data === who.id) return fail('Choose someone else to message.');
    thread = await findOrCreate(sb, { kind: 'dm', a: who.id, b: dmWith.data });
  } else if (toTeam && who.role === 'partner') thread = await findOrCreate(sb, { kind: 'portal', partnerId: who.id });
  else if (partnerIn.success && ['admin', 'coordinator'].includes(who.role)) thread = await findOrCreate(sb, { kind: 'portal', partnerId: partnerIn.data });
  if (!thread) return fail('That conversation could not be opened.');

  // Who is already in the conversation, so we can tell them.
  const { data: t } = await sb.from('threads').select('id, kind, module, record_id, record_ref, user_a, user_b, partner_id').eq('id', thread.id).maybeSingle();
  if (!t) return fail('That conversation could not be found, or you cannot see it.');
  const { data: earlier } = await sb.from('messages').select('sender_id').eq('thread_id', thread.id).limit(500);
  const priorSenders = Array.from(new Set(((earlier ?? []) as { sender_id: string | null }[]).map((m) => m.sender_id).filter((v): v is string => !!v && v !== who.id)));
  const first = (earlier ?? []).length === 0;

  const { error } = await sb.from('messages').insert({ thread_id: thread.id, sender_id: who.id, body });
  if (error) return { ...fail(friendly(error)) };

  const preview = snippet(body, 140);
  if (t.kind === 'dm') {
    const other = t.user_a === who.id ? String(t.user_b) : String(t.user_a);
    await notify(sb, { type: 'message.dm', priority: 'info', title: `Message from ${who.name}`, body: preview, module: 'messages', recordId: thread.id, ref: '', actor: who.id, users: [other] });
  } else if (t.kind === 'portal') {
    if (who.role === 'partner') {
      await notify(sb, { type: 'message.portal', priority: 'action', title: `Message from ${who.name}`, body: preview, module: 'messages', recordId: thread.id, ref: '', actor: who.id, roles: ['admin', 'coordinator'] });
    } else {
      await notify(sb, { type: 'message.portal', priority: 'info', title: 'New message from the MRI team', body: preview, module: 'messages', recordId: thread.id, ref: '', actor: who.id, users: [String(t.partner_id)] });
      // A staff reply answers the question for everyone who was told about it.
      await sb.rpc('mark_notifications_actioned', { p_record_id: thread.id, p_module: 'messages' });
    }
  } else {
    const ref = String(t.record_ref || recordRef);
    const common = { type: 'message.record', priority: 'info' as const, title: `New comment${ref ? ` on ${ref}` : ''}`, body: `${who.name}: ${preview}`, module: String(t.module), recordId: String(t.record_id), ref, actor: who.id };
    // The first comment tells the coordinators; after that, the people already in the conversation.
    await notify(sb, first ? { ...common, roles: ['admin', 'coordinator'], users: priorSenders } : { ...common, users: priorSenders });
  }
  return { status: 'success', message: thread.id };
}

/** Opens (or starts) a private conversation with a colleague and goes to it. */
export async function startDm(formData: FormData): Promise<void> {
  const to = UUID.safeParse(formData.get('to'));
  const sb = await createClient();
  const who = await me(sb);
  if (!who || !to.success || to.data === who.id) redirect('/inbox');
  const t = await findOrCreate(sb, { kind: 'dm', a: who.id, b: to.data });
  redirect(t ? `/inbox/${t.id}` : '/inbox?failed=1');
}

/** Staff open (or start) the shared conversation with one outside partner and go to it. */
export async function messagePartner(formData: FormData): Promise<void> {
  const partner = UUID.safeParse(formData.get('partner'));
  const sb = await createClient();
  const who = await me(sb);
  if (!who || !partner.success || !['admin', 'coordinator'].includes(who.role)) redirect('/inbox');
  const t = await findOrCreate(sb, { kind: 'portal', partnerId: partner.data });
  redirect(t ? `/inbox/${t.id}` : '/inbox?failed=1');
}

/** The live view of one conversation: messages with receipts. Opening it counts as reading it. */
export async function refreshThread(threadId: string): Promise<MessageView[]> {
  const id = UUID.safeParse(threadId);
  if (!id.success) return [];
  const sb = await createClient();
  const who = await me(sb);
  if (!who) return [];
  await sb.rpc('mark_thread_read', { p_thread: id.data });
  return loadMessages(sb, id.data, who.id, who.role === 'partner');
}

export async function unreadMessageCount(): Promise<number> {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return 0;
  const { data, error } = await sb.rpc('unread_message_count');
  if (error) return 0;
  return Number(data ?? 0);
}
