"use client";
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { X, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  apps,
  settingsNav,
  backToLauncher,
  detectApp,
  isSettingsPath,
  type NavGroup,
} from './nav';
import { MriBadge } from '@/components/brand/Logo';
import { AppIcon } from '@/components/ui/AppIcon';

/**
 * App-scoped sidebar — the blackwood icon rail.
 *
 * Context-switching:
 * - `/dashboard` (launcher): sidebar hidden on desktop, mobile shows app shortcuts.
 * - Inside an app (`/provenance/*`, `/production/*`, etc.): only that app's
 *   nav groups + "← Mpingo OS" back link.
 * - Inside settings/admin: settings nav + back link.
 *
 * Collapsed 72 px / expanded 264 px. Badges supported.
 */

interface SidebarProps {
  role: string;
  collapsed: boolean;
  open: boolean;
  onClose: () => void;
  /** Badge counts keyed by nav item href. E.g. { '/network/requests': 3 } */
  badges?: Record<string, number>;
}

export function Sidebar({ role, collapsed, open, onClose, badges = {} }: SidebarProps) {
  const path = usePathname();

  // Detect which context we're in
  const currentApp = detectApp(path);
  const inSettings = isSettingsPath(path);
  const onLauncher = path === '/dashboard';

  // Determine which nav groups to render
  let groups: NavGroup[];
  if (currentApp) {
    groups = currentApp.nav;
  } else if (inSettings) {
    groups = settingsNav;
  } else {
    groups = [];
  }

  // Filter items by role
  const filteredGroups = groups
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => !i.roles || i.roles.includes(role)),
    }))
    .filter((g) => g.items.length > 0);

  // On the launcher, hide the sidebar on desktop — the tiles are the nav
  const hiddenDesktop = onLauncher && filteredGroups.length === 0;

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-primary-deep/50 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Main navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r transition-all duration-200',
          'bg-gradient-to-b from-[#2F4A3A] via-[#234031] to-[#17351A] text-white/90',
          // Width
          collapsed ? 'lg:w-[72px]' : 'lg:w-[264px]',
          'w-[264px]',
          // Mobile slide
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
          // Hide sidebar on desktop when on the launcher
          hiddenDesktop && 'lg:hidden',
        )}
      >
        {/* Logo bar */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
          <Link href="/dashboard" className="flex items-center gap-3" onClick={onClose}>
            {currentApp ? <AppIcon slug={currentApp.slug} size={36} floating={false} /> : <MriBadge size={36} className="shrink-0" />}
            <span className={cn('leading-tight transition-opacity', collapsed && 'lg:hidden')}>
              <span className="block text-sm font-semibold text-white">
                {currentApp ? currentApp.name : 'Mpingo OS'}
              </span>
              <span className="block text-xs text-white/50">
                {currentApp ? currentApp.description : 'Seed-to-Tree Network'}
              </span>
            </span>
          </Link>
          <button
            onClick={onClose}
            className="rounded-md p-2 text-white/60 hover:bg-white/10 lg:hidden"
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        {/* Back to launcher link — when inside an app or settings */}
        {(currentApp || inSettings) && (
          <div className="border-b border-white/10 px-2 py-2">
            <Link
              href={backToLauncher.href}
              onClick={onClose}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                'text-white/60 transition-colors hover:bg-white/8 hover:text-white',
                collapsed && 'lg:justify-center lg:px-0',
              )}
            >
              <backToLauncher.icon size={18} className="shrink-0" />
              <span className={cn('truncate', collapsed && 'lg:hidden')}>
                {backToLauncher.title}
              </span>
            </Link>
          </div>
        )}

        {/* Navigation groups */}
        <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-4">
          {filteredGroups.map((g) => (
            <div key={g.group}>
              <p
                className={cn(
                  'mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-white/40',
                  collapsed && 'lg:hidden',
                )}
              >
                {g.group}
              </p>
              <ul className="space-y-0.5">
                {g.items.map((item) => {
                  const active = path === item.href || path.startsWith(item.href + '/');
                  const badge = badges[item.href];
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onClose}
                        title={item.title}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                          active
                            ? 'bg-white/15 text-white'
                            : 'text-white/70 hover:bg-white/8 hover:text-white',
                          collapsed && 'lg:justify-center lg:px-0',
                        )}
                      >
                        <span className="relative shrink-0">
                          <item.icon size={20} />
                          {/* Badge on icon — collapsed mode */}
                          {badge !== undefined && badge > 0 && (
                            <span
                              className={cn(
                                'absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-primary-deep',
                                !collapsed && 'lg:hidden',
                              )}
                            >
                              {badge > 99 ? '99+' : badge}
                            </span>
                          )}
                        </span>
                        <span className={cn('flex-1 truncate', collapsed && 'lg:hidden')}>
                          {item.title}
                        </span>
                        {/* Badge next to label — expanded mode */}
                        {badge !== undefined && badge > 0 && (
                          <span
                            className={cn(
                              'flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gold/20 px-1.5 text-xs font-medium text-gold',
                              collapsed && 'lg:hidden',
                            )}
                          >
                            {badge > 99 ? '99+' : badge}
                          </span>
                        )}
                        {/* Tooltip — collapsed mode */}
                        {collapsed && (
                          <span className="pointer-events-none absolute left-full ml-3 hidden whitespace-nowrap rounded-lg bg-primary-deep px-3 py-1.5 text-xs font-medium text-white shadow-lg lg:group-hover:block">
                            {item.title}
                            {badge !== undefined && badge > 0 && ` (${badge})`}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          {/* On the launcher (mobile menu): show app shortcuts + settings link */}
          {onLauncher && open && (
            <>
              <div>
                <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-white/40">
                  Apps
                </p>
                <ul className="space-y-0.5">
                  {apps.map((app) => (
                    <li key={app.slug}>
                      <Link
                        href={app.href}
                        onClick={onClose}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/70 transition-colors hover:bg-white/8 hover:text-white"
                      >
                        <app.icon size={20} className="shrink-0" />
                        <span className="truncate">{app.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-white/40">
                  Settings
                </p>
                <ul className="space-y-0.5">
                  <li>
                    <Link
                      href="/management/settings"
                      onClick={onClose}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/70 transition-colors hover:bg-white/8 hover:text-white"
                    >
                      <Settings size={20} className="shrink-0" />
                      <span className="truncate">Settings</span>
                    </Link>
                  </li>
                </ul>
              </div>
            </>
          )}

          {/* Settings shortcut at the bottom of app sidebars */}
          {currentApp && (
            <div className="mt-auto pt-4">
              <Link
                href="/management/settings"
                onClick={onClose}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                  'text-white/50 transition-colors hover:bg-white/8 hover:text-white/70',
                  collapsed && 'lg:justify-center lg:px-0',
                )}
              >
                <Settings size={18} className="shrink-0" />
                <span className={cn('truncate', collapsed && 'lg:hidden')}>Settings</span>
              </Link>
            </div>
          )}
        </nav>

        {/* Footer */}
        <div className="shrink-0 border-t border-white/10 p-3">
          <div
            className={cn(
              'text-center text-[10px] text-white/30',
              collapsed && 'lg:block',
              !collapsed && 'lg:hidden',
            )}
          >
            ●
          </div>
          <p className={cn('text-xs text-white/40', collapsed && 'lg:hidden')}>
            Mpingo Restoration Initiative
          </p>
        </div>
      </aside>
    </>
  );
}
