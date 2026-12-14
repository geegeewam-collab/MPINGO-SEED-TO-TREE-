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
  const [{ data: role }, res, sites] = await Promise.all([
    sb.rpc('current_app_role'),
    sb.from('distributions').select(COLS).order('created_at', { ascending: false }).limit(2000),
    sb.from('planting_sites').select('id,name').limit(2000),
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
  const all = ((res.data ?? []) as unknown as ListRow[]).map((r): ListRow => ({ ...r, batch_ref: one(r.batch)?.reference ?? null, site_name: siteName.get(String(r.destination_site_id)) ?? null }));
  const by = (s: string) => all.filter((r) => r.status === s);
  const draft = by('draft'), approved = by('approved'), dispatched = by('dispatched'), received = by('received');
  const kpis: KpiItem[] = [
    { label: 'Awaiting approval', value: draft.length, status: draft.length ? 'amber' : 'muted', icon: 'hourglass' },
    { label: 'Approved, ready to dispatch', value: approved.length, icon: 'clipboard' },
    { label: 'Seedlings on the way', value: sumNumbers(dispatched, (r) => r.quantity).toLocaleString('en-GB'), icon: 'truck' },
    { label: 'Seedlings delivered', value: sumNumbers(received, (r) => r.quantity).toLocaleString('en-GB'), status: 'green', icon: 'check' },
  ];
  const slow = overdue(approved, 'request_date', WAIT_DISTRIBUTION_DISPATCH_DAYS);
  const unreceived = overdue(dispatched, 'dispatch_date', WAIT_DISTRIBUTION_RECEIPT_DAYS);
  const link = (r: ListRow | null) => (r ? `${BASE}/${r.id}` : BASE);
  const attention: AttentionItem[] = [
    ...(unreceived.count ? [{ label: `${plural(unreceived.count, 'distribution')} dispatched more than ${WAIT_DISTRIBUTION_RECEIPT_DAYS} days ago and not yet marked received`, count: unreceived.count, urgency: 'urgent' as const, href: link(unreceived.oldest) }] : []),
    ...(slow.count ? [{ label: `${plural(slow.count, 'approved distribution')} waiting more than ${WAIT_DISTRIBUTION_DISPATCH_DAYS} days to be dispatched`, count: slow.count, urgency: 'warning' as const, href: link(slow.oldest) }] : []),
  ];
  const canCreate = !!def && def.createRoles.includes(String(role ?? ''));
  return <DistributionsList rows={all.slice(0, 100)} kpis={kpis} attention={attention} canCreate={canCreate} />;
}

export const instant = false;
