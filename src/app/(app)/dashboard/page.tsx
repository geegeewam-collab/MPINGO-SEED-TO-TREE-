import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { apps } from '@/components/layout/nav';
import { OnlineStatus } from '@/components/ui/OnlineStatus';

/**
 * App Launcher — the motherboard.
 * Heading + four navigation cards. No stats, no feed: its job is to get people
 * to the right operational area quickly. Cards are driven by `apps` in nav.ts.
 */

export default function DashboardPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <div className="mb-8 sm:mb-10">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Restoration workspace</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Manage your restoration activities and operations.
        </p>
        <div className="mt-3">
          <OnlineStatus />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {apps.map((app, i) => (
          <Link
            key={app.slug}
            href={app.href}
            className="group flex flex-col gap-6 rounded-2xl border border-border bg-surface p-5 transition-all duration-200 hover:border-primary/25 hover:bg-white hover:shadow-sm sm:p-6"
          >
            <div className="flex items-start justify-between">
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${app.colour}`}>
                <app.icon size={24} strokeWidth={1.75} />
              </div>
              <ArrowUpRight
                size={18}
                strokeWidth={1.75}
                className="text-muted-foreground transition-all duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
              />
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                {String(i + 1).padStart(2, '0')} — {app.name}
              </p>
              <p className="mt-1.5 text-lg font-semibold tracking-tight">{app.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">{app.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export const instant = false;
