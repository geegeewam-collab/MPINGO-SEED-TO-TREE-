import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';

// Mock next/navigation
const mockPathname = vi.fn(() => '/dashboard');
vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname(),
}));

// Mock next/link — just render an <a>
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode; [k: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

// Mock the Logo component
vi.mock('@/components/brand/Logo', () => ({
  MriBadge: ({ size, className }: { size?: number; className?: string }) => (
    <div data-testid="mri-badge" data-size={size} className={className} />
  ),
}));

import { Sidebar } from '@/components/layout/Sidebar';

describe('Sidebar', () => {
  const baseProps = {
    role: 'admin',
    collapsed: false,
    open: false,
    onClose: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('on the launcher (/dashboard)', () => {
    beforeEach(() => {
      mockPathname.mockReturnValue('/dashboard');
    });

    it('hides sidebar on desktop with lg:hidden', () => {
      const { container } = render(<Sidebar {...baseProps} />);
      const aside = container.querySelector('aside');
      expect(aside?.className).toContain('lg:hidden');
    });

    it('does not render any app nav items when closed', () => {
      const { container } = render(<Sidebar {...baseProps} />);
      const nav = container.querySelector('nav');
      // Nav should be empty — no groups rendered
      const groupLabels = nav?.querySelectorAll('p');
      expect(groupLabels?.length ?? 0).toBe(0);
    });

    it('shows app shortcuts in mobile menu when open', () => {
      const { container } = render(<Sidebar {...baseProps} open={true} />);
      const nav = container.querySelector('nav');
      expect(nav?.textContent).toContain('Collect');
      expect(nav?.textContent).toContain('Grow');
      expect(nav?.textContent).toContain('Plant');
      expect(nav?.textContent).toContain('Connect');
    });
  });

  describe('inside Collect app (/provenance)', () => {
    beforeEach(() => {
      mockPathname.mockReturnValue('/provenance/mother-trees');
    });

    it('shows only Collect app nav items', () => {
      const { container } = render(<Sidebar {...baseProps} />);
      const nav = container.querySelector('nav');
      expect(nav?.textContent).toContain('Mother Trees');
      expect(nav?.textContent).toContain('Seed Lots');
      // Other apps' items absent
      expect(nav?.textContent).not.toContain('Nurseries');
      expect(nav?.textContent).not.toContain('Planting Sites');
      expect(nav?.textContent).not.toContain('Directory');
    });

    it('shows the app name in the logo bar', () => {
      const { container } = render(<Sidebar {...baseProps} />);
      // The logo bar has the app name and description
      const logoBar = container.querySelector('.border-b');
      expect(logoBar?.textContent).toContain('Collect');
      expect(logoBar?.textContent).toContain('Source trees, seeds, provenance');
    });

    it('does not have lg:hidden on the aside', () => {
      const { container } = render(<Sidebar {...baseProps} />);
      const aside = container.querySelector('aside');
      expect(aside?.className).not.toContain('lg:hidden');
    });

    it('highlights the active item with aria-current', () => {
      const { container } = render(<Sidebar {...baseProps} />);
      const activeLink = container.querySelector('a[aria-current="page"]');
      expect(activeLink).toBeTruthy();
      expect(activeLink?.getAttribute('href')).toBe('/provenance/mother-trees');
    });

    it('renders a back-to-launcher link', () => {
      const { container } = render(<Sidebar {...baseProps} />);
      const backLink = container.querySelector('a[href="/dashboard"]');
      expect(backLink).toBeTruthy();
    });
  });

  describe('inside Grow app (/production)', () => {
    beforeEach(() => {
      mockPathname.mockReturnValue('/production/nurseries');
    });

    it('shows only Grow nav items', () => {
      const { container } = render(<Sidebar {...baseProps} />);
      const nav = container.querySelector('nav');
      expect(nav?.textContent).toContain('Nurseries');
      expect(nav?.textContent).toContain('Nursery Batches');
      expect(nav?.textContent).toContain('Distributions');
      // Not Collect items
      expect(nav?.textContent).not.toContain('Mother Trees');
    });
  });

  describe('inside settings (/admin)', () => {
    beforeEach(() => {
      mockPathname.mockReturnValue('/admin');
    });

    it('shows admin nav items', () => {
      const { container } = render(<Sidebar {...baseProps} />);
      const nav = container.querySelector('nav');
      expect(nav?.textContent).toContain('People & Access');
      expect(nav?.textContent).toContain('Audit Log');
    });

    it('does not show app items', () => {
      const { container } = render(<Sidebar {...baseProps} />);
      const nav = container.querySelector('nav');
      expect(nav?.textContent).not.toContain('Mother Trees');
      expect(nav?.textContent).not.toContain('Nurseries');
    });
  });

  describe('role filtering', () => {
    beforeEach(() => {
      mockPathname.mockReturnValue('/provenance/mother-trees');
    });

    it('hides items restricted to other roles', () => {
      const { container } = render(<Sidebar {...baseProps} role="grower" />);
      const nav = container.querySelector('nav');
      // Mother Trees requires FIELD roles: admin, coordinator, verifier — not grower
      expect(nav?.textContent).not.toContain('Mother Trees');
    });

    it('shows items for matching roles', () => {
      const { container } = render(<Sidebar {...baseProps} role="coordinator" />);
      const nav = container.querySelector('nav');
      expect(nav?.textContent).toContain('Mother Trees');
    });
  });

  describe('badges', () => {
    beforeEach(() => {
      mockPathname.mockReturnValue('/network/directory');
    });

    it('shows badge count next to item', () => {
      render(<Sidebar {...baseProps} badges={{ '/network/requests': 5 }} />);
      expect(screen.getAllByText('5').length).toBeGreaterThan(0);
    });

    it('caps badge at 99+', () => {
      render(<Sidebar {...baseProps} badges={{ '/network/requests': 150 }} />);
      expect(screen.getAllByText('99+').length).toBeGreaterThan(0);
    });
  });
});
