import { describe, it, expect } from 'vitest';
import { sumByUnit, formatTotals, formatQty, daysSince, overdue, plural } from '@/lib/collect-stats';

const now = new Date('2026-12-14T12:00:00Z');

describe('collect stats', () => {
  it('never adds kg and seeds together', () => {
    const rows = [{ q: 5, u: 'kg' }, { q: 3, u: 'kg' }, { q: 4000, u: 'seeds' }];
    const t = sumByUnit(rows, (r) => r.q, (r) => r.u);
    expect(t).toEqual({ kg: 8, seeds: 4000 });
    expect(formatTotals(t)).toBe('8 kg + 4,000 seeds');
  });

  it('ignores missing, negative and non-numeric quantities', () => {
    const t = sumByUnit([{ q: null, u: 'kg' }, { q: -4, u: 'kg' }, { q: 'x', u: 'seeds' }, { q: 7, u: 'seeds' }], (r) => r.q, (r) => r.u);
    expect(t).toEqual({ kg: 0, seeds: 7 });
  });

  it('formats an empty total as 0 and a single unit without a plus', () => {
    expect(formatTotals({ kg: 0, seeds: 0 })).toBe('0');
    expect(formatTotals({ kg: 0, seeds: 1200 })).toBe('1,200 seeds');
    expect(formatQty(2, 'kg')).toBe('2 kg');
    expect(formatQty(null, 'kg')).toBe('—');
  });

  it('counts whole days and tolerates bad dates', () => {
    expect(daysSince('2026-12-07', now)).toBe(7);
    expect(daysSince('nope', now)).toBeNull();
    expect(daysSince(null, now)).toBeNull();
  });

  it('finds overdue rows and the oldest one', () => {
    const rows = [{ id: 'a', d: '2026-12-13' }, { id: 'b', d: '2026-12-01' }, { id: 'c', d: '2026-12-05' }, { id: 'd', d: null }];
    const r = overdue(rows, 'd', 7, now);
    expect(r.count).toBe(2);
    expect(r.oldest?.id).toBe('b');
    expect(overdue([], 'd', 7, now)).toEqual({ count: 0, oldest: null });
  });

  it('pluralises', () => {
    expect(plural(1, 'seed lot')).toBe('1 seed lot');
    expect(plural(3, 'seed lot')).toBe('3 seed lots');
  });
});

import { checkSeedQuantities } from '@/lib/modules';
import { round3 } from '@/lib/collect-stats';

describe('decimal quantities', () => {
  it('allows decimals for kg but only whole numbers for seeds', () => {
    expect(checkSeedQuantities('seed-lots', 'kg', { initial_quantity: 2.5 })).toEqual({});
    expect(checkSeedQuantities('seed-lots', 'seeds', { initial_quantity: 2.5 }).initial_quantity).toMatch(/whole numbers/);
    expect(checkSeedQuantities('allocations', 'seeds', { quantity_allocated: 400 })).toEqual({});
  });

  it('rejects more than 3 decimal places and ignores blanks', () => {
    expect(checkSeedQuantities('seed-collections', 'kg', { estimated_quantity: 1.2345 }).estimated_quantity).toMatch(/3 decimal/);
    expect(checkSeedQuantities('seed-lots', 'kg', { initial_quantity: 1.25, quantity_received: '' })).toEqual({});
    expect(checkSeedQuantities('mother-trees', 'kg', { anything: 1.2345 })).toEqual({});
  });

  it('sums kg without floating-point noise', () => {
    expect(sumByUnit([{ q: 0.1 }, { q: 0.2 }], (r) => r.q, () => 'kg').kg).toBe(0.3);
    expect(round3(0.1 + 0.2)).toBe(0.3);
  });
});
