import { createClient } from '@/lib/supabase/server';
import { getModule, countyLabel } from '@/lib/modules';
import { DistributionsList } from '@/components/modules/GrowLists';
import { PageHeader } from '@/components/ui/PageHeader';
import type { KpiItem } from '@/components/ui/KpiBlock';
import type { AttentionItem } from '@/components/ui/AttentionList';
import type { ListRow } from '@/components/modules/ListPage';
import { overdue, plural, sumNumbers, WAIT_DISTRIBUTION_DISPATCH_DAYS, WAIT_DISTRIBUTION_RECEIPT_DAYS } from '@/lib/collect-stats';

const BASE = '/production/distributions';
const one = (v: unknown): Record<string, unknown> | null => (Array.isArray(v) ? (v[0] as Record<string, unknown>) ?? null : (v as Record<string, unknown> | null));
void one; void countyLabel; void sumNumbers; void overdue; void plural;

const COLS = 'id,reference,quantity,unit,intended_purpose,status,request_date,dispatch_date,receipt_date,notes,destination_site_id,batch:nursery_batches(reference)';

export default async function Page() {
  const sb = await createClient();
  const def = getModule('distributions');
  const [{ data: role }, res, sites, deliveries] = await Promise.all([
    sb.rpc('current_app_role'),
    sb.from('distributions').select(COLS).order('created_at', { ascending: false }).limit(2000),
    sb.from('planting_sites').select('id,name').limit(2000),
    sb.from('distribution_deliveries').select('distribution_id,quantity_dispatched,quantity_received,difference,status,dispatched_at').limit(5000),
  ]);
  if (res.error) {
    return (
      <div>
        <PageHeader title="Distributions" description="Seedlings sent to growers." />
        <div role="alert" className="rounded-xl border border-error/30 bg-error/5 p-4 text-sm">
          <p className="font-medium text-error">These records could not be loaded.</p>
          <p className="mt-1 text-muted-foreground">Your role may not have access to this table, or the database needs updating. Message from the database: {res.error.message}</p>
        </div>
      </div>
    );
  }
  const siteName = new Map(((sites.data ?? []) as unknown as ListRow[]).map((s) => [String(s.id), String(s.name)]));
  const dl = deliveries.error ? null : ((deliveries.data ?? []) as unknown as ListRow[]);
  const sum = (rows: ListRow[], k: string) => sumNumbers(rows, (r) => r[k]);
  const all = ((res.data ?? []) as unknown as ListRow[]).map((r): ListRow => {
    const mine = dl ? dl.filter((d) => d.distribution_id === r.id) : null;
    return { ...r, batch_ref: one(r.batch)?.reference ?? null, site_name: siteName.get(String(r.destination_site_id)) ?? null, sent: mine ? sum(mine, 'quantity_dispatched') : null, got: mine ? sum(mine, 'quantity_received') : null, short: mine ? sum(mine, 'difference') : null };
  });
  const by = (s: string) => all.filter((r) => r.status === s);
  const draft = by('draft'), approved = by('approved'), dispatched = by('dispatched'), received = by('received');
  const openDeliveries = dl ? dl.filter((d) => d.status === 'dispatched') : [];
  const kpis: KpiItem[] = [
    { label: 'Awaiting approval', value: draft.length, status: draft.length ? 'amber' : 'muted', icon: 'hourglass' },
    { label: 'Approved, ready to dispatch', value: approved.length, icon: 'clipboard' },
    { label: 'Seedlings on the way', value: (dl ? sum(openDeliveries, 'quantity_dispatched') : sumNumbers(dispatched, (r) => r.quantity)).toLocaleString('en-GB'), icon: 'truck' },
    { label: 'Seedlings delivered', value: (dl ? sum(dl, 'quantity_received') : sumNumbers(received, (r) => r.quantity)).toLocaleString('en-GB'), status: 'green', icon: 'check' },
  ];
  const slow = overdue(approved, 'request_date', WAIT_DISTRIBUTION_DISPATCH_DAYS);
  const unreceived = dl ? overdue(openDeliveries, 'dispatched_at', WAIT_DISTRIBUTION_RECEIPT_DAYS) : overdue(dispatched, 'dispatch_date', WAIT_DISTRIBUTION_RECEIPT_DAYS);
  const shortOnes = dl ? dl.filter((d) => d.status === 'received' && Number(d.difference) !== 0) : [];
  const link = (r: ListRow | null) => (r ? `${BASE}/${String(r.distribution_id ?? r.id)}` : BASE);
  const attention: AttentionItem[] = [
    ...(unreceived.count ? [{ label: `${plural(unreceived.count, dl ? 'delivery' : 'distribution', dl ? 'deliveries' : undefined)} dispatched more than ${WAIT_DISTRIBUTION_RECEIPT_DAYS} days ago and not yet confirmed received`, count: unreceived.count, urgency: 'urgent' as const, href: link(unreceived.oldest) }] : []),
    ...(shortOnes.length ? [{ label: `${plural(shortOnes.length, 'delivery', 'deliveries')} where a different quantity arrived from what was sent. These need reconciling`, count: shortOnes.length, urgency: 'warning' as const, href: link(shortOnes[0]) }] : []),
    ...(slow.count ? [{ label: `${plural(slow.count, 'approved distribution')} waiting more than ${WAIT_DISTRIBUTION_DISPATCH_DAYS} days to be dispatched`, count: slow.count, urgency: 'warning' as const, href: link(slow.oldest) }] : []),
  ];
  const canCreate = !!def && def.createRoles.includes(String(role ?? ''));
  return <DistributionsList rows={all.slice(0, 100)} kpis={kpis} attention={attention} canCreate={canCreate} />;
}

export const instant = false;
