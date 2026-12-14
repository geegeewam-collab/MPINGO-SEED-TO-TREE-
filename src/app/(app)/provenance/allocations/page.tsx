import { createClient } from '@/lib/supabase/server';
import { getModule } from '@/lib/modules';
import { AllocationsList } from '@/components/modules/CollectLists';
import { PageHeader } from '@/components/ui/PageHeader';
import { Hourglass, CheckCircle2, Scale, Factory } from 'lucide-react';
import type { KpiItem } from '@/components/ui/KpiBlock';
import type { AttentionItem } from '@/components/ui/AttentionList';
import type { ListRow } from '@/components/modules/ListPage';
import { formatTotals, overdue, plural, sumByUnit, WAIT_ALLOCATION_UNCONFIRMED_DAYS } from '@/lib/collect-stats';

const BASE = '/provenance/allocations';
const COLS = 'id,reference,quantity_allocated,unit_of_measurement,allocation_date,status,expected_activity,notes,nursery_id,seed_lot:seed_lots(reference),nursery:nurseries(name)';
const one = (v: unknown): Record<string, unknown> | null => (Array.isArray(v) ? (v[0] as Record<string, unknown>) ?? null : (v as Record<string, unknown> | null));

export default async function Page() {
  const sb = await createClient();
  const def = getModule('allocations');
  const [{ data: role }, res] = await Promise.all([
    sb.rpc('current_app_role'),
    sb.from('seed_lot_allocations').select(COLS).order('created_at', { ascending: false }).limit(2000),
  ]);
  if (res.error) {
    return (
      <div>
        <PageHeader title="Seed Allocations" description="Seed sent to nurseries." />
        <div role="alert" className="rounded-xl border border-error/30 bg-error/5 p-4 text-sm">
          <p className="font-medium text-error">These records could not be loaded.</p>
          <p className="mt-1 text-muted-foreground">Your role may not have access to this table, or the database connection is not configured. Message from the database: {res.error.message}</p>
        </div>
      </div>
    );
  }
  const all = ((res.data ?? []) as unknown as ListRow[]).map((r): ListRow => ({ ...r, lot_ref: one(r.seed_lot)?.reference ?? null, nursery_name: one(r.nursery)?.name ?? null }));
  const pending = all.filter((r) => r.status === 'pending');
  const confirmed = all.filter((r) => r.status === 'confirmed');
  const nurseries = new Set(all.filter((r) => r.status !== 'cancelled').map((r) => r.nursery_id));

  const kpis: KpiItem[] = [
    { label: 'Awaiting nursery confirmation', value: pending.length, status: pending.length ? 'amber' : 'muted', icon: Hourglass },
    { label: 'Confirmed received', value: confirmed.length, status: 'green', icon: CheckCircle2 },
    { label: 'Seed in transit', value: formatTotals(sumByUnit(pending, (r) => r.quantity_allocated, (r) => r.unit_of_measurement)), icon: Scale },
    { label: 'Nurseries receiving', value: nurseries.size, icon: Factory },
  ];
  const stale = overdue(pending, 'allocation_date', WAIT_ALLOCATION_UNCONFIRMED_DAYS);
  const attention: AttentionItem[] = stale.count
    ? [{ label: `${plural(stale.count, 'allocation')} waiting more than ${WAIT_ALLOCATION_UNCONFIRMED_DAYS} days for the nursery to confirm receipt`, count: stale.count, urgency: 'urgent', href: stale.oldest ? `${BASE}/${stale.oldest.id}` : BASE }]
    : [];

  const canCreate = !!def && def.createRoles.includes(String(role ?? ''));
  return <AllocationsList rows={all.slice(0, 100)} kpis={kpis} attention={attention} canCreate={canCreate} />;
}

export const instant = false;
