import { describe, it, expect } from 'vitest';
import { apps, settingsNav, detectApp, isSettingsPath, locate, navigation, backToLauncher } from '@/components/layout/nav';

describe('nav config', () => {
  it('exports exactly 4 apps', () => {
    expect(apps).toHaveLength(4);
    expect(apps.map((a) => a.slug)).toEqual(['collect', 'grow', 'plant', 'connect']);
  });

  it('every app has required fields', () => {
    for (const app of apps) {
      expect(app.name).toBeTruthy();
      expect(app.href).toMatch(/^\//);
      expect(app.prefixes.length).toBeGreaterThan(0);
      expect(app.nav.length).toBeGreaterThan(0);
      expect(app.icon).toBeDefined();
      expect(app.colour).toBeTruthy();
    }
  });

  it('every nav item has title, href, icon', () => {
    const allItems = apps.flatMap((a) => a.nav.flatMap((g) => g.items));
    for (const item of allItems) {
      expect(item.title).toBeTruthy();
      expect(item.href).toMatch(/^\//);
      expect(item.icon).toBeDefined();
    }
  });

  it('no duplicate hrefs across all apps', () => {
    const hrefs = apps.flatMap((a) => a.nav.flatMap((g) => g.items.map((i) => i.href)));
    const unique = new Set(hrefs);
    expect(unique.size).toBe(hrefs.length);
  });

  it('settingsNav has items', () => {
    expect(settingsNav.length).toBeGreaterThan(0);
    const items = settingsNav.flatMap((g) => g.items);
    expect(items.length).toBeGreaterThan(0);
  });

  it('backToLauncher points to /dashboard', () => {
    expect(backToLauncher.href).toBe('/dashboard');
  });

  it('legacy navigation export contains all app + settings items', () => {
    const allAppItems = apps.flatMap((a) => a.nav.flatMap((g) => g.items));
    const settingsItems = settingsNav.flatMap((g) => g.items);
    const navItems = navigation.flatMap((g) => g.items);
    expect(navItems.length).toBe(allAppItems.length + settingsItems.length);
  });
});

describe('detectApp', () => {
  it('detects Collect app from /provenance paths', () => {
    expect(detectApp('/provenance/mother-trees')?.slug).toBe('collect');
    expect(detectApp('/provenance/seed-lots/new')?.slug).toBe('collect');
    expect(detectApp('/provenance')?.slug).toBe('collect');
  });

  it('detects Grow app from /production paths', () => {
    expect(detectApp('/production/nurseries')?.slug).toBe('grow');
    expect(detectApp('/production/batches/123')?.slug).toBe('grow');
  });

  it('detects Plant app from /restoration and /field paths', () => {
    expect(detectApp('/restoration/sites')?.slug).toBe('plant');
    expect(detectApp('/restoration/events/new')?.slug).toBe('plant');
    expect(detectApp('/field')?.slug).toBe('plant');
  });

  it('detects Connect app from /network, /impact, /reports paths', () => {
    expect(detectApp('/network/directory')?.slug).toBe('connect');
    expect(detectApp('/impact/groves')?.slug).toBe('connect');
    expect(detectApp('/reports')?.slug).toBe('connect');
  });

  it('returns null for dashboard and settings', () => {
    expect(detectApp('/dashboard')).toBeNull();
    expect(detectApp('/admin')).toBeNull();
    expect(detectApp('/management/settings')).toBeNull();
  });

  it('returns null for unknown paths', () => {
    expect(detectApp('/unknown')).toBeNull();
    expect(detectApp('/')).toBeNull();
  });
});

describe('isSettingsPath', () => {
  it('returns true for admin and management paths', () => {
    expect(isSettingsPath('/admin')).toBe(true);
    expect(isSettingsPath('/admin/audit')).toBe(true);
    expect(isSettingsPath('/management/settings')).toBe(true);
    expect(isSettingsPath('/management/team')).toBe(true);
  });

  it('returns false for app paths', () => {
    expect(isSettingsPath('/dashboard')).toBe(false);
    expect(isSettingsPath('/provenance/mother-trees')).toBe(false);
    expect(isSettingsPath('/production/nurseries')).toBe(false);
  });
});

describe('locate', () => {
  it('finds Mother Trees', () => {
    const result = locate('/provenance/mother-trees');
    expect(result).toEqual({ group: 'Provenance', title: 'Mother Trees' });
  });

  it('finds sub-pages by longest prefix match', () => {
    const result = locate('/provenance/mother-trees/123/edit');
    expect(result).toEqual({ group: 'Provenance', title: 'Mother Trees' });
  });

  it('finds settings items', () => {
    const result = locate('/admin/audit');
    expect(result).toEqual({ group: 'Administration', title: 'Audit Log' });
  });

  it('returns null for unknown paths', () => {
    expect(locate('/unknown')).toBeNull();
    expect(locate('/dashboard')).toBeNull();
  });
});
