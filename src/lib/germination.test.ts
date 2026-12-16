import { describe, it, expect } from 'vitest';
import { germinationPercent } from './germination';

describe('germinationPercent', () => {
  it('rounds to a whole percent', () => { expect(germinationPercent({ sown: 300, germinated: 187 })).toEqual({ pct: 62, sown: 300, germinated: 187 }); });
  it('shows nothing when germination was not recorded', () => { expect(germinationPercent(null)).toBeNull(); expect(germinationPercent({ sown: 0, germinated: 0 })).toBeNull(); });
  it('refuses impossible numbers rather than showing them publicly', () => { expect(germinationPercent({ sown: 100, germinated: 150 })).toBeNull(); expect(germinationPercent({ sown: 100, germinated: -1 })).toBeNull(); });
  it('allows zero germination', () => { expect(germinationPercent({ sown: 50, germinated: 0 })?.pct).toBe(0); });
});
