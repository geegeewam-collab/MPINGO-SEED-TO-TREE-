// The journey of a nursery batch, worked out from its record. Pure, so it is easy to test.
export type Step = 'receive' | 'sow' | 'germination' | 'potting' | 'report' | 'review' | 'done';
export interface BatchRow {
  status?: unknown; seeds_sown?: unknown; sown_on?: unknown; creation_date?: unknown; receipt_confirmed_at?: unknown;
  germination_count?: unknown; germinated_on?: unknown; potted_count?: unknown; transplant_date?: unknown;
  seedlings_produced?: unknown; produced_approved?: unknown; current_stock?: unknown; bed_losses?: unknown; loss_count?: unknown;
  production_status?: unknown; production_review_notes?: unknown;
}
export interface JourneyItem { key: string; label: string; done: boolean; current: boolean; when: string | null; detail: string | null }

const num = (v: unknown): number | null => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const n = (v: number) => v.toLocaleString('en-GB');
export const germinationRate = (germinated: unknown, sown: unknown): number | null => {
  const g = num(germinated), s = num(sown);
  return g === null || s === null || s <= 0 ? null : Math.round((g / s) * 100);
};

/** Which single step the nursery should do next. */
export function nextStep(r: BatchRow): Step {
  const status = String(r.status ?? '');
  if (status === 'allocated') return 'receive';
  if (status === 'received') return 'sow';
  if (status === 'sowing') return 'germination';
  if (status === 'germinating') return 'potting';
  if (status === 'exhausted') return 'done';
  // growing, ready, active (older batches)
  if (r.production_status === 'submitted') return 'review';
  return 'report';
}

/** Seedlings that could still be reported ready: potted (or germinated, or sown) minus accepted and lost in the beds. */
export function reportable(r: BatchRow): number {
  const cap = num(r.potted_count) ?? num(r.germination_count) ?? num(r.seeds_sown) ?? 0;
  return Math.max(cap - (num(r.produced_approved) ?? 0) - (num(r.bed_losses) ?? 0), 0);
}

export function journey(r: BatchRow): JourneyItem[] {
  const status = String(r.status ?? '');
  const next = nextStep(r);
  const sown = num(r.seeds_sown), germ = num(r.germination_count), potted = num(r.potted_count);
  const produced = num(r.seedlings_produced) ?? 0, approved = num(r.produced_approved) ?? 0, stock = num(r.current_stock) ?? 0;
  const sownDone = !['allocated', 'received'].includes(status);
  const rate = germinationRate(germ, sown);
  const when = (v: unknown) => (v ? String(v).slice(0, 10) : null);
  return [
    { key: 'receive', label: 'Seed received', done: status !== 'allocated', current: next === 'receive', when: when(r.receipt_confirmed_at), detail: null },
    { key: 'sow', label: 'Sown', done: sownDone, current: next === 'sow', when: when(r.sown_on ?? (sownDone ? r.creation_date : null)), detail: sownDone && sown ? `${n(sown)} seeds` : null },
    { key: 'germination', label: 'Germinated', done: germ !== null, current: next === 'germination', when: when(r.germinated_on), detail: germ !== null ? `${n(germ)} seeds${rate !== null ? ` (${rate}%)` : ''}` : null },
    { key: 'potting', label: 'Potted into tubes', done: potted !== null, current: next === 'potting', when: when(r.transplant_date), detail: potted !== null ? `${n(potted)} seedlings` : null },
    { key: 'report', label: 'Seedlings ready', done: produced > 0, current: next === 'report' || next === 'review', when: null, detail: produced > 0 ? `${n(produced)} reported${r.production_status === 'submitted' ? ', waiting for review' : ''}` : null },
    { key: 'stock', label: 'Accepted as stock', done: approved > 0, current: false, when: null, detail: approved > 0 ? `${n(approved)} accepted, ${n(stock)} in stock now` : null },
  ];
}
