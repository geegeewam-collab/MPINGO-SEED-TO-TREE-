"use client";
import { ListPage, type ListCol, type ListRow } from './ListPage';
import type { KpiItem } from '@/components/ui/KpiBlock';
import type { AttentionItem } from '@/components/ui/AttentionList';
import { StatusBadge } from '@/components/ui/StatusBadge';

const COLUMNS: ListCol[] = [
  { key: 'reference', label: 'Reference' },
  { key: 'species', label: 'Species' },
  { key: 'general_location', label: 'Location' },
  { key: 'county', label: 'County' },
  { key: 'verification_status', label: 'Verification', badge: true },
  { key: 'date_recorded', label: 'Recorded', date: true },
];

const BASE = '/provenance/mother-trees';
const show = (v: unknown, suffix = '') => (v === null || v === undefined || v === '' ? '—' : `${String(v)}${suffix}`);
const date = (v: unknown) => {
  const d = new Date(String(v ?? ''));
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y text-sm">
      {items.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 py-2.5">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MotherTreesList({ rows, kpis, attention, canCreate }: { rows: ListRow[]; kpis: KpiItem[]; attention: AttentionItem[]; canCreate: boolean }) {
  return (
    <ListPage
      title="Mother Trees"
      description="Registry of source trees. Exact coordinates are private and are not shown here."
      createHref={canCreate ? `${BASE}/new` : undefined}
      createLabel="New mother tree"
      kpis={kpis}
      attention={attention}
      columns={COLUMNS}
      rows={rows}
      detailBasePath={BASE}
      footnote={`Showing the latest ${rows.length} records. Private coordinates and contact details are not shown in this list.`}
      renderPanel={(r) => ({
        title: String(r.reference ?? 'Mother tree'),
        subtitle: <StatusBadge value={String(r.verification_status ?? 'pending')} />,
        primaryAction: { label: 'Open full record', href: `${BASE}/${r.id}` },
        tabs: [
          {
            id: 'info', label: 'Info',
            content: <Facts items={[
              ['Species', show(r.species)],
              ['Location', show(r.general_location)],
              ['County', show(r.county)],
              ['Condition', show(r.tree_condition)],
              ['Diameter', show(r.dbh_cm, ' cm')],
              ['Height', show(r.height_m, ' m')],
              ['Seed collections', show(r.total_collections ?? 0)],
              ['Last collected', date(r.last_collection_date)],
              ['Recorded by', show(r.collector_name)],
              ['Date recorded', date(r.date_recorded)],
            ]} />,
          },
          {
            id: 'notes', label: 'Notes',
            content: r.observation_notes
              ? <p className="whitespace-pre-line text-sm">{String(r.observation_notes)}</p>
              : <p className="text-sm text-muted-foreground">No observations were recorded for this tree.</p>,
          },
        ],
      })}
    />
  );
}
