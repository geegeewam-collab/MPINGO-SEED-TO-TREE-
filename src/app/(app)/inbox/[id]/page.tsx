import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/PageHeader';
import { ThreadView } from '@/components/modules/ThreadView';
import { loadMessages } from '@/lib/messages';
import { getModule } from '@/lib/modules';

export const instant = false;

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/login');
  const { data: t } = await sb.from('threads').select('id, kind, module, record_id, record_ref, user_a, user_b, partner_id').eq('id', id).maybeSingle();
  if (!t) notFound();
  const otherId = t.kind === 'dm' ? (t.user_a === user.id ? String(t.user_b) : String(t.user_a)) : t.kind === 'portal' ? String(t.partner_id) : null;
  let other = '';
  if (otherId) { const { data } = await sb.rpc('person_names', { p_ids: [otherId] }); other = (data as { name: string }[] | null)?.[0]?.name ?? ''; }
  const mod = t.kind === 'record' ? getModule(String(t.module)) : null;
  const title = t.kind === 'record' ? `Thread: ${String(t.record_ref || mod?.singular || 'record')}` : t.kind === 'portal' ? other || 'Partner' : other || 'Conversation';
  const messages = await loadMessages(sb, id, user.id);
  await sb.rpc('mark_thread_read', { p_thread: id });
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/inbox" className="text-sm text-white/85 hover:text-white">Back to inbox</Link>
      <PageHeader title={title} description={t.kind === 'portal' ? 'This conversation is shared by the whole MRI team. Anyone who is an admin or coordinator can answer.' : t.kind === 'record' ? undefined : 'Private between the two of you.'}
        actions={mod && t.record_id ? <Link href={`${mod.basePath}/${String(t.record_id)}`} className="rounded-lg border border-white/60 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/15">Open the record</Link> : undefined} />
      <div className="rounded-xl border bg-surface p-5">
        <ThreadView threadId={id} target={t.kind === 'record' ? { kind: 'record', module: String(t.module), recordId: String(t.record_id) } : t.kind === 'dm' ? { kind: 'dm', dmWith: String(otherId) } : { kind: 'portal', partnerId: String(t.partner_id) }}
          initial={messages} empty="No messages yet. Say hello." />
      </div>
    </div>
  );
}
