import type { ElementType } from 'react';
import {
  FileText, TreeDeciduous, Package, Factory, Truck, Map,
  Calendar, CheckCircle2, Handshake, Users, UserCog, ClipboardList, Settings, Bell, ListChecks, MessageCircle,
  BookOpen, Contact, Sprout, Globe2, Warehouse, ArrowLeft, ShoppingBasket, Send,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface NavItem {
  title: string;
  href: string;
  icon: ElementType;
  /** Roles that see this link. Omitted = everyone signed in. DB rules control actual access. */
  roles?: string[];
}

export interface NavGroup {
  group: string;
  items: NavItem[];
}

/** An "app" in the launcher. Each app owns route prefixes and sidebar items. */
export interface AppDef {
  slug: string;
  name: string;
  description: string;
  icon: ElementType;
  /** CSS classes for the icon bg + colour on the launcher tile */
  colour: string;
  /** First page when you click the tile */
  href: string;
  /** Route prefixes this app owns — used to detect "you're in this app" */
  prefixes: string[];
  /** Sidebar nav groups inside this app */
  nav: NavGroup[];
}

// ---------------------------------------------------------------------------
// Role constants
// ---------------------------------------------------------------------------

const STAFF = ['admin', 'coordinator'];
const FIELD = ['admin', 'coordinator', 'verifier'];

// ---------------------------------------------------------------------------
// App definitions — these drive both the launcher tiles and the scoped sidebar
// ---------------------------------------------------------------------------

export const apps: AppDef[] = [
  {
    slug: 'collect',
    name: 'Collect',
    description: 'Source trees, seeds, provenance',
    icon: Sprout,
    colour: 'bg-sage text-primary',
    href: '/provenance/mother-trees',
    prefixes: ['/provenance'],
    nav: [
      {
        group: 'Provenance',
        items: [
          { title: 'Mother Trees', href: '/provenance/mother-trees', icon: TreeDeciduous, roles: FIELD },
          { title: 'Seed Collections', href: '/provenance/seed-collections', icon: ShoppingBasket, roles: FIELD },
          { title: 'Seed Lots', href: '/provenance/seed-lots', icon: Package, roles: FIELD },
          { title: 'Seed Allocations', href: '/provenance/allocations', icon: Send, roles: [...FIELD, 'nursery_operator'] },
        ],
      },
    ],
  },
  {
    slug: 'grow',
    name: 'Grow',
    description: 'Nurseries, batches, stock',
    icon: Warehouse,
    colour: 'bg-sage text-primary',
    href: '/production/nurseries',
    prefixes: ['/production'],
    nav: [
      {
        group: 'Nursery Operations',
        items: [
          { title: 'Nurseries', href: '/production/nurseries', icon: Factory, roles: [...FIELD, 'nursery_operator'] },
          { title: 'Nursery Batches', href: '/production/batches', icon: Package, roles: [...FIELD, 'nursery_operator'] },
          { title: 'Distributions', href: '/production/distributions', icon: Truck, roles: [...FIELD, 'nursery_operator', 'grower'] },
        ],
      },
    ],
  },
  {
    slug: 'plant',
    name: 'Plant',
    description: 'Sites, events, survival checks',
    icon: TreeDeciduous,
    colour: 'bg-sage text-primary',
    href: '/restoration/sites',
    prefixes: ['/restoration', '/field'],
    nav: [
      {
        group: 'Field Operations',
        items: [
          { title: 'Site Map', href: '/restoration/map', icon: Map, roles: [...FIELD, 'grower'] },
          { title: 'Planting Sites', href: '/restoration/sites', icon: Map, roles: [...FIELD, 'grower'] },
          { title: 'Planting Events', href: '/restoration/events', icon: Calendar, roles: [...FIELD, 'grower'] },
          { title: 'Survival Checks', href: '/restoration/survival', icon: CheckCircle2, roles: FIELD },
          { title: 'Field Entry', href: '/field', icon: Calendar, roles: [...FIELD, 'grower'] },
        ],
      },
    ],
  },
  {
    slug: 'connect',
    name: 'Connect',
    description: 'Directory, requests, groves, reports',
    icon: Globe2,
    colour: 'bg-sage text-primary',
    href: '/network/directory',
    prefixes: ['/network', '/impact', '/reports'],
    nav: [
      {
        group: 'Network',
        items: [
          { title: 'Directory', href: '/network/directory', icon: Contact },
          { title: 'Resource Library', href: '/network/library', icon: BookOpen },
          { title: 'Seed Requests', href: '/network/requests', icon: FileText, roles: STAFF },
          { title: 'Members', href: '/management/members', icon: Users, roles: STAFF },
        ],
      },
      {
        group: 'Impact',
        items: [
          { title: 'Sponsor Groves', href: '/impact/groves', icon: TreeDeciduous, roles: STAFF },
          { title: 'Reports', href: '/reports', icon: FileText, roles: FIELD },
        ],
      },
    ],
  },
];

/** Settings / Admin — not a launcher tile, lives behind the gear icon */
export const settingsNav: NavGroup[] = [
  {
    group: 'My work',
    items: [
      { title: 'Notifications', href: '/notifications', icon: Bell },
      { title: 'Inbox', href: '/inbox', icon: MessageCircle },
      { title: 'Assignments', href: '/assignments', icon: ListChecks },
    ],
  },
  {
    group: 'Administration',
    items: [
      { title: 'People & Access', href: '/admin', icon: UserCog, roles: ['admin'] },
      { title: 'Notification settings', href: '/admin/notifications', icon: Bell, roles: ['admin'] },
      { title: 'Audit Log', href: '/admin/audit', icon: ClipboardList, roles: ['admin'] },
      { title: 'Manage Resources', href: '/management/resources', icon: BookOpen, roles: STAFF },
      { title: 'Team', href: '/management/team', icon: Users, roles: STAFF },
      { title: 'Partners', href: '/management/partners', icon: Handshake, roles: STAFF },
      { title: 'My Account', href: '/management/settings', icon: Settings },
    ],
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Back-to-launcher item — shown at the top of every app sidebar */
export const backToLauncher: NavItem = {
  title: 'Mpingo OS',
  href: '/dashboard',
  icon: ArrowLeft,
};

/** Given a pathname, return which app the user is in (or null for launcher / settings). */
export function detectApp(path: string): AppDef | null {
  for (const app of apps) {
    for (const prefix of app.prefixes) {
      if (path === prefix || path.startsWith(prefix + '/')) return app;
    }
  }
  return null;
}

/** Given a pathname, detect if user is in a settings/admin area. */
export function isSettingsPath(path: string): boolean {
  return path.startsWith('/admin') || path.startsWith('/management') || path.startsWith('/notifications') || path.startsWith('/assignments') || path.startsWith('/inbox');
}

/** Locate the active nav item for breadcrumbs / page title. */
export function locate(path: string): { group: string; title: string } | null {
  const allGroups = [
    ...apps.flatMap((a) => a.nav),
    ...settingsNav,
  ];
  let best: { group: string; title: string; len: number } | null = null;
  for (const g of allGroups) {
    for (const i of g.items) {
      if ((path === i.href || path.startsWith(i.href + '/')) && (!best || i.href.length > best.len)) {
        best = { group: g.group, title: i.title, len: i.href.length };
      }
    }
  }
  return best ? { group: best.group, title: best.title } : null;
}

// ---------------------------------------------------------------------------
// Legacy compat — the old `navigation` export so existing code doesn't break
// until we migrate everything
// ---------------------------------------------------------------------------

export const navigation: NavGroup[] = [
  ...apps.flatMap((a) => a.nav),
  ...settingsNav,
];
