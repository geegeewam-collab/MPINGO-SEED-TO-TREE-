import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { NotificationList, type NotificationItem } from '@/components/modules/NotificationList';
import { PortalTitle, PortalEmpty, Tile, btnPrimary } from '@/components/modules/PortalBits';
import { SavePhoneForm } from '@/components/modules/PortalForms';
import { markAllRead } from '@/app/actions/notifications';
import { ago } from '@/lib/messages';
import { portalHref } from '@/lib/portal';
import { calculateSurvivalMetrics } from '@/lib/calculations/survival';

export const instant = false;

type Row = Record<string, unknown>;

export default async function PortalHome() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  const [reqs, dists, surv, notes, prof] = await Promise.all([
    sb.rpc('portal_requests'), sb.rpc('portal_distributions'), sb.rpc('portal_survival'),
    sb.from('notifications').select('id, type, priority, title, body, module, read_at, actioned_at, created_at').order('created_at', { ascending: false }).limit(12),
    sb.from('profiles').select('full_name, phone').eq('id', user?.id ?? '').maybeSingle(),
  ]);
  const requests = (reqs.data ?? []) as Row[];
  const distributions = (dists.data ?? []) as Row[];
  const reports = (surv.data ?? []) as Row[];
  const failed = !!(reqs.error || dists.error || surv.error);

  const open = requests.filter((r) => ['submitted', 'under_review', 'approved'].includes(String(r.status))).length;
  const toConfirm = distributions.flatMap((d) => ((d.deliveries ?? []) as Row[]).filter((x) => x.status === 'dispatched').map((x) => ({ d, x })));
  const planted = new Map<string, number>(); const alive = new Map<string, number>();
  for (const r of reports) { // newest report per planting event
    const k = String(r.planting_reference);
    if (!planted.has(k)) { planted.set(k, Number(r.planted)); alive.set(k, Number(r.alive)); }
  }
  const totalPlanted = Array.from(planted.values()).reduce((a, b) => a + b, 0);
  const totalAlive = Array.from(alive.values()).reduce((a, b) => a + b, 0);
  const share = calculateSurvivalMetrics(totalPlanted, totalAlive, 0, 0, 0).confirmedAliveShare;

  const items: NotificationItem[] = ((notes.data ?? []) as Row[]).map((n) => ({
    id: String(n.id), title: String(n.title), body: String(n.body ?? ''), href: portalHref(String(n.type), String(n.module)), moduleTitle: 'MRI', actor: null,
    when: ago(String(n.created_at)), read: n.read_at !== null, actioned: n.actioned_at !== null, priority: n.priority === 'action' ? 'action' : 'info',
  }));
  const unread = items.filter((n) => !n.read).length;
  const first = String(prof.data?.full_name ?? '').split(' ')[0];

  return (
    <>
      <PortalTitle title={first ? `Welcome, ${first}` : 'Welcome'} sub="Everything you have asked MRI for, and what happened to it."
        actions={<Link href="/portal/requests/new" className={btnPrimary}>Request seed or seedlings</Link>} />
      {failed && <p role="alert" className="rounded-lg border border-error/30 bg-white p-3 text-sm text-error">Some of your information could not be loaded. If this keeps happening, the partner portal database update (migration 0036) may not have been applied.</p>}
      {!prof.data?.phone && <SavePhoneForm />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Tile label="Requests in progress" value={String(open)} note={`${requests.length} made in total`} />
        <Tile label="Deliveries to confirm" value={String(toConfirm.length)} note={toConfirm.length > 0 ? 'Tell us how many arrived' : 'Nothing waiting'} tone={toConfirm.length > 0 ? 'warn' : undefined} />
        <Tile label="Trees confirmed alive" value={totalPlanted > 0 && share !== null ? `${Math.round(share)}%` : '—'} note={totalPlanted > 0 ? `${totalAlive.toLocaleString('en-GB')} of ${totalPlanted.toLocaleString('en-GB')} planted, from verified checks` : 'Appears after the first verified check'} />
      </div>
      {toConfirm.length > 0 && (
        <section className="rounded-xl border border-gold bg-gold/10 p-5" aria-label="Needs you">
          <h2 className="text-sm font-semibold">Needs you</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {toConfirm.map(({ d, x }) => <li key={String(x.id)}><Link href="/portal/distributions" className="font-medium text-primary underline">{String(d.reference)}</Link>: {Number(x.sent).toLocaleString('en-GB')} seedlings were sent. Confirm how many arrived.</li>)}
          </ul>
        </section>
      )}
      <section className="space-y-3" aria-label="Updates">
        <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Updates</h2>
          {unread > 0 && <form action={markAllRead}><button className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-accent">Mark all as read</button></form>}</div>
        {items.length === 0 ? <PortalEmpty title="No updates yet" body="When your request is reviewed, a delivery is sent, or a survival report is ready, you will see it here." /> : <NotificationList items={items} />}
      </section>
    </>
  );
}
