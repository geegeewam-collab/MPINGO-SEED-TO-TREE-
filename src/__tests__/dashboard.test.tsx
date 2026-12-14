import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

// Mock next/link
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode; [k: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

import DashboardPage from '@/app/(app)/dashboard/page';
import { apps } from '@/components/layout/nav';

describe('DashboardPage (Launcher)', () => {
  it('renders all 4 app tiles with correct hrefs', () => {
    const { container } = render(<DashboardPage />);
    const links = container.querySelectorAll('a');
    // Should have exactly 4 tile links
    expect(links).toHaveLength(4);

    const hrefs = Array.from(links).map((l) => l.getAttribute('href'));
    for (const app of apps) {
      expect(hrefs).toContain(app.href);
    }
  });

  it('each tile contains the app name and description', () => {
    const { container } = render(<DashboardPage />);
    for (const app of apps) {
      const link = container.querySelector(`a[href="${app.href}"]`);
      expect(link).toBeTruthy();
      expect(link?.textContent).toContain(app.name);
      expect(link?.textContent).toContain(app.description);
    }
  });
});
