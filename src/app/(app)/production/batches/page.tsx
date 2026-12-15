import { createClient } from '@/lib/supabase/server';
import { getModule, countyLabel } from '@/lib/modules';
import { BatchesList } from '@/components/modules/GrowLists';
import { PageHeader } from '@/components/ui/PageHeader';
import type { KpiItem } from '@/components/ui/KpiBlock';
import type { AttentionItem } from '@/components/ui/AttentionList';
import type { ListRow } from '@/components/modules/ListPage';
import { overdue, plural, sumNumbers, WAIT_BATCH_UNCONFIRMED_DAYS, WAIT_BATCH_NO_INSPECTION_DAYS, WAIT_BATCH_UNSOWN_DAYS } from '@/lib/collect-stats';

const BASE = '/production/batches';
const one = (v: unknown): Record<string, unknown> | null => (Array.isArray(v) ? (v[0] as Record<string, unknown>) ?? null : (v as Record<string, unknown> | null));
void one; void countyLabel; void sumNumbers; void overdue; void plural;

const OLD_COLS = 'id,reference,seeds_sown,seedlings_produced,current_stock,propagation_stage,status,allocation_date,receipt_confirmed_at,creation_date,last_inspection,germination_count,loss_count,ready_count,production_status,notes,seed_lot:seed_lots(reference),nursery:nurseries(name)';

// The newer columns arrive with migration 0027. Until it has been run, fall back to the older list so the page still loads.
const COLS = OLD_COLS.replace('creation_date,', 'creation_date,sown_on,potted_count,');

export default async function Page() {
  const sb = await createClient();
  const def = getModule('batches');
  const [{ data: role }, first] = await Promise.all([
    sb.rpc('current_app_role'),
    sb.from('nursery_batches').select(COLS).order('created_at', { ascending: false }).limit(2000),
  ]);
  const res = first.error?.code === '42703' ? await sb.from('nursery_batches').select(OLD_COLS).order('created_at', { ascending: false }).limit(2000) : first;
  if (res.error) {
    return (
      <div>
        <PageHeader title="Nursery Batches" description="Seed sown at nurseries." />
        <div role="alert" className="rounded-xl border border-error/30 bg-error/5 p-4 text-sm">
          <p className="font-medium text-error">These records could not be loaded.</p>
          <p className="mt-1 text-muted-foreground">Your role may not have access to this table, or the database needs updating. Message from the database: {res.error.message}</p>
        </div>
      </div>
    );
  }
  const all = ((res.data ?? []) as unknown as ListRow[]).map((r): ListRow => ({ ...r, nursery_name: one(r.nursery)?.name ?? null, lot_ref: one(r.seed_lot)?.reference ?? null, checked: r.last_inspection ?? r.creation_date }));
  const live = all.filter((r) => r.status !== 'exhausted');
  const awaiting = live.filter((r) => r.status === 'allocated');
  const ready = live.filter((r) => r.status === 'ready');
  const growing = live.filter((r) => ['received', 'sowing', 'germinating', 'growing', 'active'].includes(String(r.status)));
  const kpis: KpiItem[] = [
    { label: 'Active batches', value: live.length, icon: 'factory' },
    { label: 'Seedlings in stock', value: sumNumbers(live, (r) => r.current_stock).toLocaleString('en-GB'), status: 'green', icon: 'tree' },
    { label: 'Ready to distribute', value: sumNumbers(ready, (r) => r.current_stock).toLocaleString('en-GB'), icon: 'package' },
    { label: 'Awaiting nursery receipt', value: awaiting.length, status: awaiting.length ? 'amber' : 'muted', icon: 'inbox' },
  ];
  const unconfirmed = overdue(awaiting, 'allocation_date', WAIT_BATCH_UNCONFIRMED_DAYS);
  const unsown = overdue(live.filter((r) => r.status === 'received'), 'receipt_confirmed_at', WAIT_BATCH_UNSOWN_DAYS);
  const unchecked = overdue(growing, 'checked', WAIT_BATCH_NO_INSPECTION_DAYS);
  const toReview = live.filter((r) => r.production_status === 'submitted');
  const link = (r: ListRow | null) => (r ? `${BASE}/${r.id}` : BASE);
  const attention: AttentionItem[] = [
    ...(unconfirmed.count ? [{ label: `${plural(unconfirmed.count, 'batch', 'batches')} allocated more than ${WAIT_BATCH_UNCONFIRMED_DAYS} days ago and not yet confirmed received by the nursery`, count: unconfirmed.count, urgency: 'urgent' as const, href: link(unconfirmed.oldest) }] : []),
    ...(unsown.count ? [{ label: `${plural(unsown.count, 'batch', 'batches')} received more than ${WAIT_BATCH_UNSOWN_DAYS} days ago and not yet sown. Mpingo seed loses viability quickly`, count: unsown.count, urgency: 'urgent' as const, href: link(unsown.oldest) }] : []),
    ...(toReview.length ? [{ label: `${plural(toReview.length, 'production report')} submitted and waiting for review. Figures only become accepted stock once approved`, count: toReview.length, urgency: 'warning' as const, href: link(toReview[0]) }] : []),
    ...(unchecked.count ? [{ label: `${plural(unchecked.count, 'growing batch', 'growing batches')} with no inspection logged for ${WAIT_BATCH_NO_INSPECTION_DAYS} days`, count: unchecked.count, urgency: 'warning' as const, href: link(unchecked.oldest) }] : []),
  ];
  const canCreate = !!def && def.createRoles.includes(String(role ?? ''));
  return <BatchesList rows={all.slice(0, 100)} kpis={kpis} attention={attention} canCreate={canCreate} />;
}

export const instant = false;
