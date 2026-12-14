import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { ReactNode } from 'react';

vi.mock('next/link', () => ({ default: ({ href, children, ...p }: { href: string; children: ReactNode }) => <a href={href} {...p}>{children}</a> }));

import { SeedLotsList, AllocationsList } from '@/components/modules/CollectLists';

const lots = [
  { id: 'l1', reference: 'SL-001', species: 'Lot one species', collection_date: '2026-11-01', initial_quantity: 10, current_quantity: 6, unit_of_measurement: 'kg', status: 'in_storage', date_received: '2026-11-03', quantity_received: 10 },
  { id: 'l2', reference: 'SL-002', species: 'Lot two species', collection_date: '2026-12-10', initial_quantity: 5000, current_quantity: 5000, unit_of_measurement: 'seeds', status: 'collected' },
];

describe('Collect lists', () => {
  it('shows each lot in its own unit', () => {
    render(<SeedLotsList rows={lots} kpis={[]} attention={[]} canCreate />);
    expect(screen.getByText('6 kg')).toBeInTheDocument();
    expect(screen.getAllByText('5,000 seeds').length).toBe(2); // initial and available
  });

  it('offers allocation only for a received lot with seed left', () => {
    const { unmount } = render(<SeedLotsList rows={lots} kpis={[]} attention={[]} canCreate />);
    fireEvent.click(screen.getByText('Lot one species'));
    expect(screen.getByText('Allocate to a nursery')).toHaveAttribute('href', '/provenance/allocations/new');
    expect(screen.getByText('4 kg')).toBeInTheDocument(); // allocated = 10 - 6
    unmount();
    render(<SeedLotsList rows={lots} kpis={[]} attention={[]} canCreate />);
    fireEvent.click(screen.getByText('Lot two species'));
    expect(screen.queryByText('Allocate to a nursery')).toBeNull();
    expect(screen.getByText('Not yet received')).toBeInTheDocument();
  });

  it('hides the allocate link from roles that cannot create', () => {
    render(<SeedLotsList rows={lots} kpis={[]} attention={[]} canCreate={false} />);
    fireEvent.click(screen.getByText('Lot one species'));
    expect(screen.queryByText('Allocate to a nursery')).toBeNull();
  });

  it('shows allocation lot and nursery names', () => {
    render(<AllocationsList rows={[{ id: 'a1', reference: 'ALLOC-1', lot_ref: 'SL-001', nursery_name: 'Lodwar Nursery', quantity_allocated: 2, unit_of_measurement: 'kg', allocation_date: '2026-12-01', status: 'pending' }]} kpis={[]} attention={[]} canCreate />);
    expect(screen.getByText('Lodwar Nursery')).toBeInTheDocument();
    expect(screen.getByText('2 kg')).toBeInTheDocument();
  });
});
