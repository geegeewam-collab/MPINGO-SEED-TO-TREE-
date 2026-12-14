import { createClient } from '@/lib/supabase/server';
import { getModule } from '@/lib/modules';
import { SeedLotsList } from '@/components/modules/CollectLists';
import { PageHeader } from '@/components/ui/PageHeader';
import { Boxes, PackageCheck, Truck, Inbox } from 'lucide-react';
import type { KpiItem } from '@/components/ui/KpiBlock';
import type { AttentionItem } from '@/components/ui/AttentionList';
import type { ListRow } from '@/components/modules/ListPage';
import { formatTotals, overdue, plural, sumByUnit, WAIT_NOT_RECEIVED_DAYS, WAIT_UNALLOCATED_DAYS } from '@/lib/collect-stats';

const BASE = '/provenance/seed-lots';
const COLS = 'id,reference,species,collection_date,initial_quantity,current_quantity,unit_of_measurement,status,date_received,quantity_received,storage_location,storage_conditions,quality_certification,provenance_notes,processing_notes';
const ALLOCATABLE = ['received', 'in_storage', 'allocating'];

export default async function Page() {
  const sb = await createClient();
  const def = getModule('seed-lots');
  const [{ data: role }, res] = await Promise.all([
    sb.rpc('current_app_role'),
    sb.from('seed_lots').select(COLS).order('created_at', { ascending: false }).limit(2000),
  ]);
  if (res.error) {
    return (
      <div>
        <PageHeader title="Seed Lots" description="Seed received into the system." />
        <div role="alert" className="rounded-xl border border-error/30 bg-error/5 p-4 text-sm">
          <p className="font-medium text-error">These records could not be loaded.</p>
          <p className="mt-1 text-muted-foreground">Your role may not have access to this table, or the database connection is not configured. Message from the database: {res.error.message}</p>
        </div>
      </div>
    );
  }
  const all = (res.data ?? []) as unknown as ListRow[];
  const live = all.filter((r) => !['exhausted', 'archived'].includes(String(r.status)));
  const ready = live.filter((r) => ALLOCATABLE.includes(String(r.status)));
  const unreceived = live.filter((r) => r.status === 'collected');

  const readyTotals = sumByUnit(ready, (r) => r.current_quantity, (r) => r.unit_of_measurement);
  const allocatedTotals = sumByUnit(live, (r) => Number(r.initial_quantity) - Number(r.current_quantity), (r) => r.unit_of_measurement);
  const kpis: KpiItem[] = [
    { label: 'Active lots', value: live.length, icon: Boxes },
    { label: 'Ready to allocate', value: formatTotals(readyTotals), status: 'green', icon: PackageCheck },
    { label: 'Allocated to nurseries', value: formatTotals(allocatedTotals), icon: Truck },
    { label: 'Awaiting receipt', value: unreceived.length, status: unreceived.length ? 'amber' : 'muted', icon: Inbox },
  ];

  const notReceived = overdue(unreceived, 'collection_date', WAIT_NOT_RECEIVED_DAYS);
  const waiting = overdue(ready.filter((r) => Number(r.current_quantity) > 0), 'collection_date', WAIT_UNALLOCATED_DAYS);
  const link = (r: ListRow | null) => (r ? `${BASE}/${r.id}` : BASE);
  const attention: AttentionItem[] = [
    ...(notReceived.count ? [{ label: `${plural(notReceived.count, 'lot')} collected over ${WAIT_NOT_RECEIVED_DAYS} days ago and not yet marked received. Mpingo seed loses viability quickly`, count: notReceived.count, urgency: 'urgent' as const, href: link(notReceived.oldest) }] : []),
    ...(waiting.count ? [{ label: `${plural(waiting.count, 'lot')} with seed still unallocated more than ${WAIT_UNALLOCATED_DAYS} days after collection`, count: waiting.count, urgency: 'warning' as const, href: link(waiting.oldest) }] : []),
  ];

  const canCreate = !!def && def.createRoles.includes(String(role ?? ''));
  return <SeedLotsList rows={all.slice(0, 100)} kpis={kpis} attention={attention} canCreate={canCreate} />;
}

export const instant = false;
