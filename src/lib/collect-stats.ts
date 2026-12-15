/**
 * Numbers for the Collect app (seed collections, seed lots, allocations).
 *
 * Rules these helpers enforce, from the project brief:
 *  - Seed is counted either in kg or as a number of seeds. The two are NEVER added together.
 *  - Mpingo seed loses viability quickly, so time spent waiting is surfaced, not hidden.
 */

export type Unit = 'kg' | 'seeds';
export type Totals = Record<Unit, number>;

/** Days a lot may wait before staff are nudged. These are prompts, not scientific limits; confirm with KEFRI/the seed specialist. */
export const WAIT_NOT_RECEIVED_DAYS = 7;
export const WAIT_UNALLOCATED_DAYS = 30;
export const WAIT_COLLECTION_UNREGISTERED_DAYS = 3;
export const WAIT_ALLOCATION_UNCONFIRMED_DAYS = 7;

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function unitOf(v: unknown): Unit {
  return v === 'kg' ? 'kg' : 'seeds';
}

/** Sum a quantity per unit. Rows with a missing or negative quantity count as 0. */
export function sumByUnit<T>(rows: T[], qty: (r: T) => unknown, unit: (r: T) => unknown): Totals {
  const t: Totals = { kg: 0, seeds: 0 };
  for (const r of rows) {
    const n = Number(qty(r));
    if (Number.isFinite(n) && n > 0) t[unitOf(unit(r))] += n;
  }
  // Kilograms carry decimals; round away floating-point noise such as 0.1 + 0.2.
  t.kg = round3(t.kg);
  t.seeds = round3(t.seeds);
  return t;
}

/** "12 kg + 4,000 seeds", "4,000 seeds", or "0" when there is nothing. */
export function formatTotals(t: Totals): string {
  const parts: string[] = [];
  if (t.kg > 0) parts.push(`${t.kg.toLocaleString('en-GB')} kg`);
  if (t.seeds > 0) parts.push(`${t.seeds.toLocaleString('en-GB')} seeds`);
  return parts.length ? parts.join(' + ') : '0';
}

export function formatQty(n: unknown, unit: unknown): string {
  const v = n === null || n === undefined || n === '' ? NaN : Number(n);
  return Number.isFinite(v) ? `${v.toLocaleString('en-GB')} ${unitOf(unit) === 'kg' ? 'kg' : 'seeds'}` : '—';
}

/** Whole days between a date (or timestamp) and now. Returns null for a missing or invalid date. */
export function daysSince(date: unknown, now: Date = new Date()): number | null {
  if (!date) return null;
  const d = new Date(String(date));
  if (Number.isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((now.getTime() - d.getTime()) / 86_400_000));
}

export interface Oldest<T> { count: number; oldest: T | null }

/** Rows older than `days` by `dateKey`, with the oldest one so the attention item can link straight to it. */
export function overdue<T extends Record<string, unknown>>(rows: T[], dateKey: string, days: number, now: Date = new Date()): Oldest<T> {
  let oldest: T | null = null;
  let oldestAge = -1;
  let count = 0;
  for (const r of rows) {
    const age = daysSince(r[dateKey], now);
    if (age === null || age < days) continue;
    count++;
    if (age > oldestAge) { oldest = r; oldestAge = age; }
  }
  return { count, oldest };
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

// Grow app wait thresholds (days). Placeholders to confirm with the nursery coordinators.
export const WAIT_BATCH_UNCONFIRMED_DAYS = 7;
export const WAIT_BATCH_NO_INSPECTION_DAYS = 14;
// Mpingo seed loses viability quickly, so seed received but not yet sown is a risk (Chronicle, seed viability). Confirm the real limit with KEFRI.
export const WAIT_BATCH_UNSOWN_DAYS = 7;
export const WAIT_NURSERY_APPROVAL_DAYS = 7;
export const WAIT_DISTRIBUTION_DISPATCH_DAYS = 7;
export const WAIT_DISTRIBUTION_RECEIPT_DAYS = 14;

/** Whole-number sum of a numeric column (seedlings are always whole). */
export function sumNumbers<T>(rows: T[], pick: (r: T) => unknown): number {
  let t = 0;
  for (const r of rows) { const n = Number(pick(r)); if (Number.isFinite(n)) t += n; }
  return t;
}

export const count = (n: unknown): string => (Number.isFinite(Number(n)) && n !== null && n !== '' ? Number(n).toLocaleString('en-GB') : '—');
