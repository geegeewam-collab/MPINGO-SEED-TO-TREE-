import { createClient } from '@/lib/supabase/server';
import { PortalTitle } from '@/components/modules/PortalBits';
import { ThreadView } from '@/components/modules/ThreadView';
import { loadMessages } from '@/lib/messages';

export const instant = false;

export default async function PortalMessages() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  const { data: t } = await sb.from('threads').select('id').eq('kind', 'portal').eq('partner_id', user?.id ?? '').maybeSingle();
  const threadId = t ? String(t.id) : null;
  const messages = threadId && user ? await loadMessages(sb, threadId, user.id, true) : [];
  if (threadId) await sb.rpc('mark_thread_read', { p_thread: threadId });
  return (
    <>
      <PortalTitle title="Messages" sub="Write to the MRI team about a request, a delivery or your trees. Any coordinator can answer." />
      <div className="rounded-xl border bg-surface p-5">
        <ThreadView threadId={threadId} target={{ kind: 'portal' }} initial={messages} empty="No messages yet. Ask us anything." />
      </div>
    </>
  );
}
