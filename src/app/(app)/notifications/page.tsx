import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { NotificationList, type NotificationItem } from '@/components/modules/NotificationList';
import { getNotifications, markAllRead } from '@/app/actions/notifications';
import { getModule } from '@/lib/modules';
import { createClient } from '@/lib/supabase/server';
import { EmailDigestToggle } from '@/components/modules/EmailDigestToggle';
import { cn } from '@/lib/utils';

export const instant = false;

const TABS = [
  { key: 'action', label: 'Action needed' },
  { key: 'updates', label: 'Updates' },
  { key: 'all', label: 'Everything' },
] as const;

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((new Date().getTime() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as (typeof TABS)[number]['key']) : 'action';
  const { rows, failed } = await getNotifications({ limit: 100 });
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  const { data: prof } = user ? await sb.from('profiles').select('email_digest').eq('id', user.id).maybeSingle() : { data: null };
  const digestOn = prof?.email_digest !== false;

  const all: NotificationItem[] = rows.map((r) => {
    const mod = getModule(String(r.module));
    const id = r.record_id ? String(r.record_id) : null;
    return {
      id: String(r.id),
      title: String(r.title),
      body: String(r.body ?? ''),
      href: r.module === 'messages' && id ? `/inbox/${id}` : mod && id ? `${mod.basePath}/${id}` : null,
      moduleTitle: r.module === 'messages' ? 'Messages' : mod?.title ?? String(r.module),
      actor: r.actorName,
      when: ago(String(r.created_at)),
      read: r.read_at !== null,
      actioned: r.actioned_at !== null,
      priority: r.priority === 'action' ? 'action' : 'info',
    };
  });

  const pending = all.filter((n) => n.priority === 'action' && !n.actioned);
  const shown = tab === 'action' ? pending : tab === 'updates' ? all.filter((n) => n.priority === 'info' || n.actioned) : all;
  const unread = all.filter((n) => !n.read).length;

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Everything that needs you, and everything that changed, in one place."
        actions={unread > 0 ? (
          <form action={markAllRead}><button className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-accent">Mark all as read</button></form>
        ) : undefined}
      />
      <nav aria-label="Notification views" className="mb-4 flex gap-2">
        {TABS.map((t) => (
          <Link key={t.key} href={`/notifications?tab=${t.key}`} aria-current={tab === t.key ? 'page' : undefined}
            className={cn('rounded-full px-4 py-1.5 text-sm font-medium', tab === t.key ? 'bg-white text-primary-deep' : 'bg-white/15 text-white hover:bg-white/25')}>
            {t.label}{t.key === 'action' && pending.length > 0 ? ` (${pending.length})` : ''}
          </Link>
        ))}
      </nav>
      <EmailDigestToggle initial={digestOn} />
      {failed && <p role="alert" className="mb-4 rounded-lg border border-error/30 bg-white p-3 text-sm text-error">Notifications could not be loaded. If this keeps happening, the notifications database update (migration 0029) may not have been applied.</p>}
      {shown.length === 0 && !failed ? (
        <EmptyState
          title={tab === 'action' ? 'Nothing is waiting on you' : 'No notifications yet'}
          body={tab === 'action' ? 'When something needs your review or approval it will appear here.' : 'Updates appear here as records are created, reviewed and approved.'}
        />
      ) : shown.length > 0 ? <NotificationList items={shown} /> : null}
    </div>
  );
}
