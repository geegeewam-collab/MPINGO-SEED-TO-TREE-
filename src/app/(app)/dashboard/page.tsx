import Link from 'next/link';
import { Sprout, Factory, TreeDeciduous, Globe } from 'lucide-react';
import type { ElementType } from 'react';

/**
 * App Launcher — minimal tile grid.
 * Icon + name only. No stats, no greeting, no notification feed.
 * Grid is extensible — more apps can be added as tiles later.
 */

interface AppTile {
  name: string;
  description: string;
  href: string;
  icon: ElementType;
  /** Colour of the icon background ring */
  colour: string;
}

const apps: AppTile[] = [
  {
    name: 'Collect',
    description: 'Source trees, seed lots, provenance',
    href: '/provenance/mother-trees',
    icon: Sprout,
    colour: 'bg-primary/10 text-primary',
  },
  {
    name: 'Grow',
    description: 'Nurseries, batches, stock',
    href: '/production/nurseries',
    icon: Factory,
    colour: 'bg-gold/10 text-amber-text',
  },
  {
    name: 'Plant',
    description: 'Sites, events, survival checks',
    href: '/restoration/sites',
    icon: TreeDeciduous,
    colour: 'bg-success/10 text-success',
  },
  {
    name: 'Connect',
    description: 'Directory, requests, groves, reports',
    href: '/network/directory',
    icon: Globe,
    colour: 'bg-sage text-primary-deep',
  },
];

export default function DashboardPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-2xl">
        <div className="grid grid-cols-2 gap-4 sm:gap-6">
          {apps.map((app) => (
            <Link
              key={app.name}
              href={app.href}
              className="group flex flex-col items-center gap-4 rounded-2xl border border-black/5 bg-surface p-6 text-center transition-all hover:border-primary/20 hover:shadow-lg sm:p-8"
            >
              <div className={`flex h-14 w-14 items-center justify-center rounded-2xl ${app.colour} transition-transform group-hover:scale-110 sm:h-16 sm:w-16`}>
                <app.icon size={28} className="sm:h-8 sm:w-8" />
              </div>
              <div>
                <p className="text-base font-semibold sm:text-lg">{app.name}</p>
                <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{app.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export const instant = false;
