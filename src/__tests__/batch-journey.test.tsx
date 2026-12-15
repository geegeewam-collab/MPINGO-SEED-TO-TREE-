import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { nextStep, reportable, germinationRate, journey } from '@/lib/batch-journey';
import { BatchJourney } from '@/components/modules/BatchJourney';

describe('nextStep', () => {
  it('follows the nursery through the batch', () => {
    expect(nextStep({ status: 'allocated' })).toBe('receive');
    expect(nextStep({ status: 'received' })).toBe('sow');
    expect(nextStep({ status: 'sowing' })).toBe('germination');
    expect(nextStep({ status: 'germinating' })).toBe('potting');
    expect(nextStep({ status: 'growing', production_status: 'draft' })).toBe('report');
    expect(nextStep({ status: 'growing', production_status: 'submitted' })).toBe('review');
    expect(nextStep({ status: 'exhausted' })).toBe('done');
  });
  it('treats older "active" batches as growing', () => { expect(nextStep({ status: 'active' })).toBe('report'); });
});

describe('germinationRate', () => {
  it('is germinated divided by sown, rounded', () => { expect(germinationRate(62, 100)).toBe(62); expect(germinationRate(1, 3)).toBe(33); });
  it('is null until counted or when nothing was sown', () => { expect(germinationRate(null, 100)).toBeNull(); expect(germinationRate(5, 0)).toBeNull(); });
  it('allows zero germination', () => { expect(germinationRate(0, 100)).toBe(0); });
});

describe('reportable', () => {
  it('is potted minus accepted minus lost in the beds', () => { expect(reportable({ potted_count: 80, produced_approved: 30, bed_losses: 5 })).toBe(45); });
  it('falls back to germinated, then sown', () => { expect(reportable({ germination_count: 50, seeds_sown: 100 })).toBe(50); expect(reportable({ seeds_sown: 100 })).toBe(100); });
  it('never goes below zero', () => { expect(reportable({ potted_count: 10, produced_approved: 20 })).toBe(0); });
});

describe('journey', () => {
  it('marks what is done and what is next', () => {
    const j = journey({ status: 'germinating', seeds_sown: 100, germination_count: 62, sown_on: '2026-12-01', germinated_on: '2026-12-20' });
    expect(j.find((s) => s.key === 'sow')).toMatchObject({ done: true, detail: '100 seeds' });
    expect(j.find((s) => s.key === 'germination')).toMatchObject({ done: true, detail: '62 seeds (62%)' });
    expect(j.find((s) => s.key === 'potting')).toMatchObject({ done: false, current: true });
    expect(j.find((s) => s.key === 'stock')?.done).toBe(false);
  });
  it('shows a report waiting for review', () => {
    const j = journey({ status: 'growing', seeds_sown: 100, potted_count: 50, seedlings_produced: 40, produced_approved: 0, production_status: 'submitted' });
    expect(j.find((s) => s.key === 'report')?.detail).toBe('40 reported, waiting for review');
  });
});

describe('BatchJourney', () => {
  it('renders the steps in order', () => {
    render(<BatchJourney row={{ status: 'sowing', seeds_sown: 100, sown_on: '2026-12-01' }} />);
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items[1]).toContain('Sown');
    expect(items[1]).toContain('100 seeds');
    expect(screen.getByText('next')).toBeTruthy();
    expect(items).toHaveLength(6);
  });
});
