import Link from 'next/link';
import { apps } from '@/components/layout/nav';

/**
 * App Launcher — the motherboard.
 *
 * Minimal 2×2 tile grid. Icon + name + description. No stats, no greeting,
 * no notification feed. Tiles are driven by the `apps` config in nav.ts —
 * single source of truth for both the launcher and the scoped sidebar.
 */

export default function DashboardPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="w-full max-w-2xl">
        <div className="grid grid-cols-2 gap-4 sm:gap-6">
          {apps.map((app) => (
            <Link
              key={app.slug}
              href={app.href}
              className="group flex flex-col items-center gap-4 rounded-2xl border border-black/5 bg-surface p-6 text-center transition-all hover:border-primary/20 hover:shadow-lg sm:p-8"
            >
              <div
                className={`flex h-14 w-14 items-center justify-center rounded-2xl ${app.colour} transition-transform group-hover:scale-110 sm:h-16 sm:w-16`}
              >
                <app.icon size={28} className="sm:h-8 sm:w-8" />
              </div>
              <div>
                <p className="text-base font-semibold sm:text-lg">{app.name}</p>
                <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                  {app.description}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export const instant = false;
