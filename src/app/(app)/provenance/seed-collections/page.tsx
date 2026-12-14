import { createClient } from '@/lib/supabase/server';
import { countyLabel, getModule } from '@/lib/modules';
import { SeedCollectionsList } from '@/components/modules/CollectLists';
import { PageHeader } from '@/components/ui/PageHeader';
import { ShoppingBasket, ClipboardCheck, CalendarDays, MapPin } from 'lucide-react';
import type { KpiItem } from '@/components/ui/KpiBlock';
import type { AttentionItem } from '@/components/ui/AttentionList';
import type { ListRow } from '@/components/modules/ListPage';
import { formatTotals, overdue, plural, sumByUnit, WAIT_COLLECTION_UNREGISTERED_DAYS } from '@/lib/collect-stats';

const BASE = '/provenance/seed-collections';
const COLS = 'id,reference,collection_date,collector_name,collection_location,county,estimated_quantity,unit_of_measurement,status,seed_maturity,collection_method,collection_notes';

export default async function Page() {
  const sb = await createClient();
  const def = getModule('seed-collections');
  const [{ data: role }, res] = await Promise.all([
    sb.rpc('current_app_role'),
    sb.from('seed_collections').select(COLS).order('collection_date', { ascending: false }).limit(2000),
  ]);
  if (res.error) {
    return (
      <div>
        <PageHeader title="Seed Collections" description="Seed gathered from mother trees." />
        <div role="alert" className="rounded-xl border border-error/30 bg-error/5 p-4 text-sm">
          <p className="font-medium text-error">These records could not be loaded.</p>
          <p className="mt-1 text-muted-foreground">Your role may not have access to this table, or the database connection is not configured. Message from the database: {res.error.message}</p>
        </div>
      </div>
    );
  }
  const all = ((res.data ?? []) as unknown as ListRow[]).map((r): ListRow => ({ ...r, county_label: countyLabel(r.county) }));
  const year = new Date().getFullYear();
  const thisYear = all.filter((r) => new Date(String(r.collection_date)).getFullYear() === year);
  const unregistered = all.filter((r) => r.status === 'collected');
  const counties = new Set(all.map((r) => r.county).filter(Boolean));

  const kpis: KpiItem[] = [
    { label: 'Collections', value: all.length, icon: ShoppingBasket },
    { label: 'Not yet registered', value: unregistered.length, status: unregistered.length ? 'amber' : 'muted', icon: ClipboardCheck },
    { label: `Collected in ${year}`, value: formatTotals(sumByUnit(thisYear, (r) => r.estimated_quantity, (r) => r.unit_of_measurement)), icon: CalendarDays },
    { label: 'Counties', value: counties.size, icon: MapPin },
  ];
  const late = overdue(unregistered, 'collection_date', WAIT_COLLECTION_UNREGISTERED_DAYS);
  const attention: AttentionItem[] = late.count
    ? [{ label: `${plural(late.count, 'collection')} still marked collected after ${WAIT_COLLECTION_UNREGISTERED_DAYS}+ days. Register them so the seed can be received as a lot`, count: late.count, urgency: 'warning', href: late.oldest ? `${BASE}/${late.oldest.id}` : BASE }]
    : [];

  const canCreate = !!def && def.createRoles.includes(String(role ?? ''));
  return <SeedCollectionsList rows={all.slice(0, 100)} kpis={kpis} attention={attention} canCreate={canCreate} />;
}

export const instant = false;
