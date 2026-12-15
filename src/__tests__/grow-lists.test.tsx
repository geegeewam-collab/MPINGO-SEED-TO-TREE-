import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { ReactNode } from 'react';

vi.mock('next/link', () => ({ default: ({ href, children, ...p }: { href: string; children: ReactNode }) => <a href={href} {...p}>{children}</a> }));

import { BatchesList, DistributionsList, NurseriesList, rate } from '@/components/modules/GrowLists';

describe('rate', () => {
  it('shows a percentage only when both numbers exist', () => {
    expect(rate(45, 60)).toBe('75%');
    expect(rate(null, 60)).toBe('—');
    expect(rate(10, 0)).toBe('—');
    expect(rate('', 50)).toBe('—');
  });
});

describe('Grow lists', () => {
  it('batch panel shows germination only when recorded', () => {
    const rows = [
      { id: 'b1', reference: 'BATCH-1', nursery_name: 'Kwale Nursery', lot_ref: 'SL-1', seeds_sown: 200, current_stock: 120, status: 'growing', germination_count: 150, loss_count: 10 },
      { id: 'b2', reference: 'BATCH-2', nursery_name: 'Other Nursery', lot_ref: 'SL-2', seeds_sown: 100, current_stock: 0, status: 'allocated' },
    ];
    const { unmount } = render(<BatchesList rows={rows} kpis={[]} attention={[]} canCreate />);
    fireEvent.click(screen.getByText('Kwale Nursery'));
    expect(screen.getByText('150 (75%)')).toBeInTheDocument();
    unmount();
    render(<BatchesList rows={rows} kpis={[]} attention={[]} canCreate />);
    fireEvent.click(screen.getByText('Other Nursery'));
    expect(screen.getAllByText('Not recorded').length).toBeGreaterThan(0);
  });

  it('distribution panel says seedlings, never trees planted', () => {
    const rows = [{ id: 'd1', reference: 'DIST-1', batch_ref: 'BATCH-1', site_name: 'Ridge Site', quantity: 300, status: 'dispatched', request_date: '2026-12-01' }];
    render(<DistributionsList rows={rows} kpis={[]} attention={[]} canCreate={false} />);
    fireEvent.click(screen.getByText('Ridge Site'));
    expect(screen.getAllByText('Seedlings').length).toBeGreaterThan(0);
    expect(screen.queryByText(/trees planted/i, { selector: 'dt' })).toBeNull();
  });

  it('distribution panel reconciles sent against received', () => {
    const rows = [{ id: 'd2', reference: 'DIST-2', site_name: 'Hill Site', quantity: 300, status: 'dispatched', sent: 200, got: 190, short: 10 }];
    render(<DistributionsList rows={rows} kpis={[]} attention={[]} canCreate={false} />);
    fireEvent.click(screen.getByText('Hill Site'));
    expect(screen.getByText('Sent so far')).toBeInTheDocument();
    expect(screen.getByText('10 fewer arrived than were sent')).toBeInTheDocument();
  });

  it('nursery panel says whether MRI supports it directly', () => {
    const rows = [{ id: 'n2', reference: 'NUR-2', name: 'Tubes Nursery', approval_status: 'approved', verification_status: 'unverified', mri_supported: true }];
    render(<NurseriesList rows={rows} kpis={[]} attention={[]} canCreate={false} />);
    fireEvent.click(screen.getByText('Tubes Nursery'));
    expect(screen.getByText('Directly supported by MRI')).toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument();
  });

  it('nursery list shows stock and hides create without permission', () => {
    const rows = [{ id: 'n1', reference: 'NUR-1', name: 'Kwale Nursery', county_label: 'Kwale', stock_label: '1,200', approval_status: 'approved', verification_status: 'verified', batch_count: 2, stock: 1200 }];
    render(<NurseriesList rows={rows} kpis={[]} attention={[]} canCreate={false} />);
    expect(screen.getByText('1,200')).toBeInTheDocument();
    expect(screen.queryByText('New nursery')).toBeNull();
  });
});
