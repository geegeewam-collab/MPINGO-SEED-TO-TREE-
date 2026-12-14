"use client";
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { navigation, type NavGroup } from './nav';
import { MriBadge } from '@/components/brand/Logo';

/**
 * REAGLE / BitTorrent pattern — blackwood icon rail.
 * - Collapsed (desktop): 72 px wide, icons only, group labels hidden.
 * - Expanded (desktop hover/click or mobile sheet): 264 px, full labels.
 * - Badge counts show on the icon in collapsed mode.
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
  const groups: (NavGroup & { items: NavGroup['items'] })[] = navigation
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.roles || i.roles.includes(role)) }))
    .filter((g) => g.items.length > 0);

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
          // Blackwood background — the design direction calls for it
          'bg-primary-deep text-white/90',
          // Width
          collapsed ? 'lg:w-[72px]' : 'lg:w-[264px]',
          'w-[264px]',
          // Mobile slide
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        {/* Logo bar */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
          <Link href="/dashboard" className="flex items-center gap-3" onClick={onClose}>
            <MriBadge size={36} className="shrink-0" />
            <span className={cn('leading-tight transition-opacity', collapsed && 'lg:hidden')}>
              <span className="block text-sm font-semibold text-white">Mpingo OS</span>
              <span className="block text-xs text-white/50">Seed-to-Tree Network</span>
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

        {/* Navigation groups */}
        <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-4">
          {groups.map((g) => (
            <div key={g.group}>
              <p
                className={cn(
                  'mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-white/40',
                  collapsed && 'lg:hidden'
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
                          {/* Badge on icon — visible when collapsed */}
                          {badge !== undefined && badge > 0 && (
                            <span className={cn(
                              'absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-primary-deep',
                              !collapsed && 'lg:hidden'
                            )}>
                              {badge > 99 ? '99+' : badge}
                            </span>
                          )}
                        </span>
                        <span className={cn('flex-1 truncate', collapsed && 'lg:hidden')}>
                          {item.title}
                        </span>
                        {/* Badge next to label — visible when expanded */}
                        {badge !== undefined && badge > 0 && (
                          <span className={cn(
                            'flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gold/20 px-1.5 text-xs font-medium text-gold',
                            collapsed && 'lg:hidden'
                          )}>
                            {badge > 99 ? '99+' : badge}
                          </span>
                        )}
                        {/* Tooltip on collapsed mode */}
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
        </nav>

        {/* Collapsed-mode group separator — a subtle line in the icon rail */}
        <div className="shrink-0 border-t border-white/10 p-3">
          <div className={cn('text-center text-[10px] text-white/30', collapsed && 'lg:block', !collapsed && 'lg:hidden')}>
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
