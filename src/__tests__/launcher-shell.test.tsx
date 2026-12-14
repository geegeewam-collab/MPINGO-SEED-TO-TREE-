import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...p }: { href: string; children: React.ReactNode; [k: string]: unknown }) => <a href={href} {...p}>{children}</a>,
}));
vi.mock('@/lib/offline/db', () => ({
  subscribeQueue: () => () => {},
  getQueueCount: () => 0,
  refreshQueueCount: async () => {},
}));

import { LauncherShell } from '@/components/layout/LauncherShell';

const setup = (role = 'admin') =>
  render(<LauncherShell name="Grifo" role={role} userId="u1"><div data-testid="tiles" /></LauncherShell>);

describe('LauncherShell', () => {
  it('renders the workspace title, tiles slot and brand footer', () => {
    setup();
    expect(screen.getByText('Workspace')).toBeInTheDocument();
    expect(screen.getByTestId('tiles')).toBeInTheDocument();
    expect(screen.getByText('Mpingo Restoration Initiative')).toBeInTheDocument();
  });

  it('search finds pages across apps', () => {
    setup();
    fireEvent.change(screen.getByLabelText('Search pages'), { target: { value: 'nurser' } });
    expect(screen.getByRole('link', { name: /Nurseries/ })).toHaveAttribute('href', '/production/nurseries');
  });

  it('search respects roles', () => {
    setup('grower');
    fireEvent.change(screen.getByLabelText('Search pages'), { target: { value: 'mother' } });
    expect(screen.getByText('Nothing found')).toBeInTheDocument();
  });

  it('profile menu offers sign out', () => {
    setup();
    fireEvent.click(screen.getByLabelText('Profile'));
    expect(screen.getByText('Sign out')).toBeInTheDocument();
    expect(screen.getByText('Grifo')).toBeInTheDocument();
  });
});
