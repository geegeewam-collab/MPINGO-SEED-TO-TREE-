import { createClient } from '@/lib/supabase/server';
import { getModule, countyLabel } from '@/lib/modules';
import { NurseriesList } from '@/components/modules/GrowLists';
import { PageHeader } from '@/components/ui/PageHeader';
import type { KpiItem } from '@/components/ui/KpiBlock';
import type { AttentionItem } from '@/components/ui/AttentionList';
import type { ListRow } from '@/components/modules/ListPage';
import { overdue, plural, sumNumbers, WAIT_NURSERY_APPROVAL_DAYS } from '@/lib/collect-stats';

const BASE = '/production/nurseries';
const one = (v: unknown): Record<string, unknown> | null => (Array.isArray(v) ? (v[0] as Record<string, unknown>) ?? null : (v as Record<string, unknown> | null));
void one; void countyLabel; void sumNumbers; void overdue; void plural;

export default async function Page() {
  const sb = await createClient();
  const def = getModule('nurseries');
  const [{ data: role }, res, batches] = await Promise.all([
    sb.rpc('current_app_role'),
    sb.from('nurseries').select('id,reference,name,general_location,county,approval_status,verification_status,capacity_seedlings,created_at').order('created_at', { ascending: false }).limit(1000),
    sb.from('nursery_batches').select('nursery_id,current_stock,status').limit(5000),
  ]);
  if (res.error) {
    return (
      <div>
        <PageHeader title="Nurseries" description="Partner nurseries." />
        <div role="alert" className="rounded-xl border border-error/30 bg-error/5 p-4 text-sm">
          <p className="font-medium text-error">These records could not be loaded.</p>
          <p className="mt-1 text-muted-foreground">Your role may not have access to this table, or the database needs updating. Message from the database: {res.error.message}</p>
        </div>
      </div>
    );
  }
  const live = ((batches.data ?? []) as unknown as ListRow[]).filter((b) => b.status !== 'exhausted');
  const all = ((res.data ?? []) as unknown as ListRow[]).map((r): ListRow => {
    const mine = live.filter((b) => b.nursery_id === r.id);
    return { ...r, county_label: countyLabel(r.county), batch_count: mine.length, stock: sumNumbers(mine, (b) => b.current_stock), stock_label: batches.error ? '—' : sumNumbers(mine, (b) => b.current_stock).toLocaleString('en-GB') };
  });
  const approved = all.filter((r) => r.approval_status === 'approved');
  const pending = all.filter((r) => r.approval_status === 'pending');
  const kpis: KpiItem[] = [
    { label: 'Approved nurseries', value: approved.length, status: 'green', icon: 'factory' },
    { label: 'Awaiting approval', value: pending.length, status: pending.length ? 'amber' : 'muted', icon: 'hourglass' },
    { label: 'Seedlings in stock', value: sumNumbers(approved, (r) => r.stock).toLocaleString('en-GB'), icon: 'tree' },
    { label: 'Capacity per season', value: sumNumbers(approved, (r) => r.capacity_seedlings).toLocaleString('en-GB'), icon: 'boxes' },
  ];
  const waiting = overdue(pending, 'created_at', WAIT_NURSERY_APPROVAL_DAYS);
  const attention: AttentionItem[] = waiting.count
    ? [{ label: `${plural(waiting.count, 'nursery', 'nurseries')} waiting more than ${WAIT_NURSERY_APPROVAL_DAYS} days for approval`, count: waiting.count, urgency: 'warning', href: waiting.oldest ? `${BASE}/${waiting.oldest.id}` : BASE }]
    : [];
  const canCreate = !!def && def.createRoles.includes(String(role ?? ''));
  return <NurseriesList rows={all.slice(0, 100)} kpis={kpis} attention={attention} canCreate={canCreate} />;
}

export const instant = false;
