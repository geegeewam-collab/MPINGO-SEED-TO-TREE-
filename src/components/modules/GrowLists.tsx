"use client";
import { ListPage, type ListCol, type ListRow } from './ListPage';
import type { KpiItem } from '@/components/ui/KpiBlock';
import type { AttentionItem } from '@/components/ui/AttentionList';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { count, daysSince } from '@/lib/collect-stats';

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
const Notes = ({ text }: { text: unknown }) => (text ? <p className="whitespace-pre-line text-sm">{String(text)}</p> : <p className="text-sm text-muted-foreground">No notes were recorded.</p>);
/** Percentage of a whole, or a dash when either number is missing. */
export const rate = (part: unknown, whole: unknown): string => {
  const p = Number(part), w = Number(whole);
  return part === null || part === undefined || part === '' || !Number.isFinite(p) || !Number.isFinite(w) || w <= 0 ? '—' : `${Math.round((p / w) * 100)}%`;
};

interface Shared { rows: ListRow[]; kpis: KpiItem[]; attention: AttentionItem[]; canCreate: boolean }

/* ------------------------------- Nurseries ------------------------------- */
const NURSERY_COLS: ListCol[] = [
  { key: 'reference', label: 'Reference' },
  { key: 'name', label: 'Name' },
  { key: 'county_label', label: 'County' },
  { key: 'stock_label', label: 'Seedlings in stock', align: 'right' },
  { key: 'approval_status', label: 'Approval', badge: true },
  { key: 'verification_status', label: 'Verification', badge: true },
];

export function NurseriesList({ rows, kpis, attention, canCreate }: Shared) {
  return (
    <ListPage
      title="Nurseries" description="Nursery operators and research stations raising Mpingo seedlings close to restoration sites. Only approved nurseries receive seed."
      createHref={canCreate ? '/production/nurseries/new' : undefined} createLabel="New nursery"
      kpis={kpis} attention={attention} columns={NURSERY_COLS} rows={rows} detailBasePath="/production/nurseries"
      footnote={`Showing ${rows.length} nurseries. Stock is the seedlings currently in each nursery's batches.`}
      renderPanel={(r) => ({
        title: String(r.name), subtitle: <StatusBadge value={String(r.approval_status)} />,
        primaryAction: { label: 'Open full record', href: `/production/nurseries/${r.id}` },
        tabs: [{ id: 'info', label: 'Info', content: <Facts items={[
          ['Reference', show(r.reference)], ['Location', show(r.general_location)], ['County', show(r.county_label)],
          ['Verification', <StatusBadge key="v" value={String(r.verification_status)} />],
          ['Directly supported by MRI', r.mri_supported === true ? 'Yes' : 'No'],
          ['Capacity per season', r.capacity_seedlings != null ? `${count(r.capacity_seedlings)} seedlings` : '—'],
          ['Active batches', count(r.batch_count)], ['Seedlings in stock', count(r.stock)],
        ]} /> }],
      })}
    />
  );
}

/* --------------------------------- Batches -------------------------------- */
const BATCH_COLS: ListCol[] = [
  { key: 'reference', label: 'Reference' },
  { key: 'nursery_name', label: 'Nursery' },
  { key: 'lot_ref', label: 'Seed lot' },
  { key: 'seeds_sown', label: 'Seeds sown', align: 'right' },
  { key: 'current_stock', label: 'In stock', align: 'right' },
  { key: 'status', label: 'Status', badge: true },
];

export function BatchesList({ rows, kpis, attention, canCreate }: Shared) {
  return (
    <ListPage
      title="Nursery Batches" description="A batch starts when seed is allocated to a nursery, then follows it through sowing, germination and potting to seedlings ready for distribution."
      createHref={canCreate ? '/production/batches/new' : undefined} createLabel="New batch"
      kpis={kpis} attention={attention} columns={BATCH_COLS} rows={rows} detailBasePath="/production/batches"
      footnote={`Showing the latest ${rows.length} batches. Germination is shown only once a count has been recorded.`}
      renderPanel={(r) => ({
        title: String(r.reference), subtitle: <StatusBadge value={String(r.status)} />,
        primaryAction: { label: 'Open full record', href: `/production/batches/${r.id}` },
        tabs: [
          { id: 'info', label: 'Info', content: <Facts items={[
            ['Nursery', show(r.nursery_name)], ['Seed lot', show(r.lot_ref)], ['Stage', show(String(r.propagation_stage ?? '').replace(/_/g, ' '))],
            ['Allocated', date(r.allocation_date)], ['Sown', date(r.sown_on ?? r.creation_date)],
            ['Seeds sown', count(r.seeds_sown)],
            ['Germinated', r.germination_count != null ? `${count(r.germination_count)} (${rate(r.germination_count, r.seeds_sown)})` : 'Not recorded'],
            ['Potted into tubes', r.potted_count != null ? count(r.potted_count) : 'Not recorded'],
            ['Lost', r.loss_count != null ? count(r.loss_count) : 'Not recorded'],
            ['Ready for distribution', r.ready_count != null ? count(r.ready_count) : 'Not recorded'],
            ['Production report', show(r.production_status)],
            ['In stock now', count(r.current_stock)],
            ['Last inspection', r.last_inspection ? `${date(r.last_inspection)} (${daysSince(r.last_inspection)} days ago)` : 'None logged'],
          ]} /> },
          { id: 'notes', label: 'Notes', content: <Notes text={r.notes} /> },
        ],
      })}
    />
  );
}

/* ------------------------------ Distributions ----------------------------- */
const DIST_COLS: ListCol[] = [
  { key: 'reference', label: 'Reference' },
  { key: 'batch_ref', label: 'From batch' },
  { key: 'site_name', label: 'Destination' },
  { key: 'quantity', label: 'Seedlings', align: 'right' },
  { key: 'request_date', label: 'Requested', date: true },
  { key: 'status', label: 'Status', badge: true },
];

export function DistributionsList({ rows, kpis, attention, canCreate }: Shared) {
  return (
    <ListPage
      title="Distributions" description="Seedlings sent from nurseries to growers and planting sites. Stock is deducted when a distribution is dispatched."
      createHref={canCreate ? '/production/distributions/new' : undefined} createLabel="New distribution"
      kpis={kpis} attention={attention} columns={DIST_COLS} rows={rows} detailBasePath="/production/distributions"
      footnote={`Showing the latest ${rows.length} distributions. These are seedlings distributed, not trees planted.`}
      renderPanel={(r) => ({
        title: String(r.reference), subtitle: <StatusBadge value={String(r.status)} />,
        primaryAction: { label: 'Open full record', href: `/production/distributions/${r.id}` },
        tabs: [
          { id: 'info', label: 'Info', content: <Facts items={[
            ['Seedlings', count(r.quantity)], ['From batch', show(r.batch_ref)], ['Destination', show(r.site_name)],
            ['Purpose', show(r.intended_purpose)], ['Requested', date(r.request_date)],
            ['Dispatched', date(r.dispatch_date)], ['Received', date(r.receipt_date)],
            ...(r.sent != null ? ([
              ['Sent so far', count(r.sent)], ['Confirmed received', count(r.got)],
              ['Difference', Number(r.short) ? `${count(r.short)} fewer arrived than were sent` : 'None'],
            ] as [string, React.ReactNode][]) : []),
          ]} /> },
          { id: 'notes', label: 'Notes', content: <Notes text={r.notes} /> },
        ],
      })}
    />
  );
}
