import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { ReactNode } from 'react';

vi.mock('next/link', () => ({ default: ({ href, children, ...p }: { href: string; children: ReactNode }) => <a href={href} {...p}>{children}</a> }));

import { MotherTreesList } from '@/components/modules/MotherTreesList';

const rows = [
  { id: 'a1', reference: 'MT-001', species: 'Dalbergia melanoxylon', general_location: 'Kwale hills', county: 'kwale', verification_status: 'pending', date_recorded: '2026-03-02', dbh_cm: 31, total_collections: 2, observation_notes: 'Good crown' },
  { id: 'b2', reference: 'MT-002', species: 'Dalbergia melanoxylon', general_location: 'Lamu', verification_status: 'verified', date_recorded: '2026-03-05' },
];

describe('MotherTreesList', () => {
  it('shows KPIs, attention items and rows', () => {
    render(<MotherTreesList rows={rows}
      kpis={[{ label: 'Registered', value: 2, icon: 'tree' }, { label: 'Awaiting check', value: 1, icon: 'hourglass' }]}
      attention={[{ label: '1 mother tree awaiting a verification check', href: '/provenance/mother-trees/a1', count: 1, urgency: 'warning' }]}
      canCreate />);
    expect(screen.getByText('Registered')).toBeInTheDocument();
    expect(screen.getByText(/awaiting a verification check/)).toBeInTheDocument();
    expect(screen.getByText('MT-001')).toBeInTheDocument();
    expect(screen.getByText('New mother tree')).toHaveAttribute('href', '/provenance/mother-trees/new');
  });

  it('hides the create button when the role cannot create', () => {
    render(<MotherTreesList rows={rows} kpis={[]} attention={[]} canCreate={false} />);
    expect(screen.queryByText('New mother tree')).toBeNull();
  });

  it('opens the side panel with the record on row click', () => {
    render(<MotherTreesList rows={rows} kpis={[]} attention={[]} canCreate={false} />);
    fireEvent.click(screen.getByText('Kwale hills'));
    expect(screen.getByText('31 cm')).toBeInTheDocument();
    expect(screen.getByText('Open full record').closest('a')).toHaveAttribute('href', '/provenance/mother-trees/a1');
  });
});
