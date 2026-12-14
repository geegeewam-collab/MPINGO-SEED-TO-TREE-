import Link from 'next/link';
import { apps } from '@/components/layout/nav';
import { AppIcon } from '@/components/ui/AppIcon';

/**
 * Launcher tiles. The chrome around them (photo, top bar, search) lives in
 * LauncherShell, which AppShell swaps in for /dashboard. Tiles are driven by
 * `apps` in nav.ts — icon and name only.
 */

export default function DashboardPage() {
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
      {apps.map((app, i) => (
        <Link
          key={app.slug}
          href={app.href}
          className="group flex flex-col items-center gap-4 outline-none"
        >
          <AppIcon slug={app.slug} index={i} size={76} />
          <span className="text-base font-medium lowercase tracking-wide text-white drop-shadow-[0_1px_3px_rgba(0,0,0,.45)] transition-transform duration-200 group-hover:-translate-y-0.5 group-focus-visible:underline">
            {app.name}
          </span>
        </Link>
      ))}
    </div>
  );
}

export const instant = false;
