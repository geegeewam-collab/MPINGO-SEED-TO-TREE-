"use client";
import Link from 'next/link';
import { ListPage, type ListCol, type ListRow } from './ListPage';
import type { KpiItem } from '@/components/ui/KpiBlock';
import type { AttentionItem } from '@/components/ui/AttentionList';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { daysSince, formatQty } from '@/lib/collect-stats';

const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));
const date = (v: unknown) => {
  const d = new Date(String(v ?? ''));
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};
function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y text-sm">
      {items.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
      ))}
    </dl>
  );
}
const Empty = ({ text }: { text: string }) => <p className="text-sm text-muted-foreground">{text}</p>;
const Notes = ({ parts }: { parts: [string, unknown][] }) => {
  const filled = parts.filter(([, v]) => v);
  return filled.length ? <div className="space-y-4 text-sm">{filled.map(([k, v]) => <div key={k}><p className="text-xs font-medium text-muted-foreground">{k}</p><p className="mt-1 whitespace-pre-line">{String(v)}</p></div>)}</div> : <Empty text="No notes were recorded." />;
};

interface Shared { rows: ListRow[]; kpis: KpiItem[]; attention: AttentionItem[]; canCreate: boolean }

/* ----------------------------- Seed lots ----------------------------- */
const LOT_COLS: ListCol[] = [
  { key: 'reference', label: 'Reference' },
  { key: 'species', label: 'Species' },
  { key: 'collection_date', label: 'Collected', date: true },
  { key: 'initial_quantity', label: 'Initial', unit: 'unit_of_measurement', align: 'right' },
  { key: 'current_quantity', label: 'Available', unit: 'unit_of_measurement', align: 'right' },
  { key: 'status', label: 'Status', badge: true },
];

export function SeedLotsList({ rows, kpis, attention, canCreate }: Shared) {
  return (
    <ListPage
      title="Seed Lots"
      description="Seed received into the system, with its source and what is left to allocate to nurseries."
      createHref={canCreate ? '/provenance/seed-lots/new' : undefined} createLabel="New seed lot"
      kpis={kpis} attention={attention} columns={LOT_COLS} rows={rows} detailBasePath="/provenance/seed-lots"
      footnote={`Showing the latest ${rows.length} lots. Kilograms and seed counts are always shown separately. Collection places stay internal.`}
      renderPanel={(r) => {
        const initial = Number(r.initial_quantity), left = Number(r.current_quantity);
        const allocatable = ['received', 'in_storage', 'allocating'].includes(String(r.status)) && left > 0;
        return {
          title: String(r.reference), subtitle: <StatusBadge value={String(r.status)} />,
          primaryAction: { label: 'Open full record', href: `/provenance/seed-lots/${r.id}` },
          tabs: [
            { id: 'info', label: 'Info', content: (
              <div className="space-y-4">
                <Facts items={[
                  ['Species', show(r.species)],
                  ['Collected', `${date(r.collection_date)}${daysSince(r.collection_date) !== null ? ` (${daysSince(r.collection_date)} days ago)` : ''}`],
                  ['Received', r.date_received ? `${date(r.date_received)}${r.quantity_received != null ? ` · ${formatQty(r.quantity_received, r.unit_of_measurement)}` : ''}` : 'Not yet received'],
                  ['Initial quantity', formatQty(initial, r.unit_of_measurement)],
                  ['Allocated to nurseries', Number.isFinite(initial - left) ? formatQty(initial - left, r.unit_of_measurement) : '—'],
                  ['Available', formatQty(left, r.unit_of_measurement)],
                  ['Storage', show(r.storage_location)],
                  ['Storage conditions', show(r.storage_conditions)],
                  ['Quality checks', show(r.quality_certification)],
                ]} />
                {allocatable && canCreate && <Link href="/provenance/allocations/new" className="inline-block rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Allocate to a nursery</Link>}
              </div>
            ) },
            { id: 'notes', label: 'Notes', content: <Notes parts={[['Provenance', r.provenance_notes], ['Processing', r.processing_notes]]} /> },
          ],
        };
      }}
    />
  );
}

/* -------------------------- Seed collections -------------------------- */
const COLLECTION_COLS: ListCol[] = [
  { key: 'reference', label: 'Reference' },
  { key: 'collection_date', label: 'Collected', date: true },
  { key: 'collector_name', label: 'Collector' },
  { key: 'collection_location', label: 'Place' },
  { key: 'county_label', label: 'County' },
  { key: 'estimated_quantity', label: 'Estimated', unit: 'unit_of_measurement', align: 'right' },
  { key: 'status', label: 'Status', badge: true },
];

export function SeedCollectionsList({ rows, kpis, attention, canCreate }: Shared) {
  return (
    <ListPage
      title="Seed Collections"
      description="Each trip to gather seed from one or more mother trees. A collection becomes a seed lot once the seed is received."
      createHref={canCreate ? '/provenance/seed-collections/new' : undefined} createLabel="New collection"
      kpis={kpis} attention={attention} columns={COLLECTION_COLS} rows={rows} detailBasePath="/provenance/seed-collections"
      footnote={`Showing the latest ${rows.length} collections. Quantities in the field are estimates until the seed is received.`}
      renderPanel={(r) => ({
        title: String(r.reference), subtitle: <StatusBadge value={String(r.status)} />,
        primaryAction: { label: 'Open full record', href: `/provenance/seed-collections/${r.id}` },
        tabs: [
          { id: 'info', label: 'Info', content: <Facts items={[
            ['Collected', date(r.collection_date)], ['Collector', show(r.collector_name)], ['Place', show(r.collection_location)],
            ['County', show(r.county_label)], ['Estimated quantity', formatQty(r.estimated_quantity, r.unit_of_measurement)],
            ['Method', show(String(r.collection_method ?? '').replace(/_/g, ' '))], ['Maturity', show(r.seed_maturity)],
          ]} /> },
          { id: 'notes', label: 'Notes', content: <Notes parts={[['Collection notes', r.collection_notes]]} /> },
        ],
      })}
    />
  );
}

/* ------------------------------ Allocations ------------------------------ */
const ALLOC_COLS: ListCol[] = [
  { key: 'reference', label: 'Reference' },
  { key: 'lot_ref', label: 'Seed lot' },
  { key: 'nursery_name', label: 'Nursery' },
  { key: 'quantity_allocated', label: 'Quantity', unit: 'unit_of_measurement', align: 'right' },
  { key: 'allocation_date', label: 'Allocated', date: true },
  { key: 'status', label: 'Status', badge: true },
];

export function AllocationsList({ rows, kpis, attention, canCreate }: Shared) {
  return (
    <ListPage
      title="Seed Allocations"
      description="Seed sent from a lot to an approved nursery. An allocation is only counted as received once the nursery confirms it."
      createHref={canCreate ? '/provenance/allocations/new' : undefined} createLabel="New allocation"
      kpis={kpis} attention={attention} columns={ALLOC_COLS} rows={rows} detailBasePath="/provenance/allocations"
      footnote={`Showing the latest ${rows.length} allocations.`}
      renderPanel={(r) => ({
        title: String(r.reference), subtitle: <StatusBadge value={String(r.status)} />,
        primaryAction: { label: 'Open full record', href: `/provenance/allocations/${r.id}` },
        tabs: [
          { id: 'info', label: 'Info', content: <Facts items={[
            ['Seed lot', show(r.lot_ref)], ['Nursery', show(r.nursery_name)], ['Quantity', formatQty(r.quantity_allocated, r.unit_of_measurement)],
            ['Allocated', `${date(r.allocation_date)}${r.status === 'pending' && daysSince(r.allocation_date) !== null ? ` (${daysSince(r.allocation_date)} days ago)` : ''}`],
            ['Expected activity', show(r.expected_activity)],
          ]} /> },
          { id: 'notes', label: 'Notes', content: <Notes parts={[['Notes', r.notes]]} /> },
        ],
      })}
    />
  );
}
