"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, MessageCircle, Menu, Search, User, LogOut, Settings } from 'lucide-react';
import { subscribeQueue, getQueueCount, refreshQueueCount } from '@/lib/offline/db';
import { OnlineStatus } from '@/components/ui/OnlineStatus';
import { apps, settingsNav, type NavItem } from './nav';

/**
 * The launcher chrome: full-bleed photo, top bar (menu · WORKSPACE · bell · chat · profile),
 * search, and the app tiles passed in as children. Replaces the normal Header/Sidebar on /dashboard.
 *
 * Background: put the photo at public/launcher-bg.jpg. If the file is missing the layered
 * gradients below (green with sun rays) show instead.
 */

const BG = [
  'url(/launcher-bg.jpg) center / cover no-repeat',
  'conic-gradient(from 195deg at 0% 0%, transparent 0deg, rgba(255,243,190,.34) 7deg, transparent 15deg, rgba(255,243,190,.22) 24deg, transparent 34deg, rgba(255,243,190,.16) 46deg, transparent 58deg)',
  'radial-gradient(ellipse 60% 50% at 0% 0%, rgba(255,240,190,.45), transparent 70%)',
  'linear-gradient(165deg, #7C9A82 0%, #55725F 50%, #2F4A3A 100%)',
].join(', ');

interface Entry extends NavItem { area: string }

function useEntries(role: string): Entry[] {
  return useMemo(() => {
    const out: Entry[] = [];
    for (const a of apps) for (const g of a.nav) for (const i of g.items) out.push({ ...i, area: a.name });
    for (const g of settingsNav) for (const i of g.items) out.push({ ...i, area: 'Settings' });
    return out.filter((e) => !e.roles || e.roles.includes(role));
  }, [role]);
}

function Popover({ onClose, align, children }: { onClose: () => void; align: 'left' | 'right'; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <>
      <button className="fixed inset-0 z-30 cursor-default" aria-label="Close" onClick={onClose} tabIndex={-1} />
      <div className={`absolute top-12 z-40 w-64 rounded-2xl border border-border bg-white p-2 text-foreground shadow-xl ${align === 'left' ? 'left-0' : 'right-0'}`}>
        {children}
      </div>
    </>
  );
}

const iconBtn = 'relative flex h-10 w-10 items-center justify-center rounded-full text-white drop-shadow transition-colors hover:bg-white/15';

export function LauncherShell({ name, role, userId, children }: { name: string; role: string; userId: string; children: React.ReactNode }) {
  const router = useRouter();
  const [menu, setMenu] = useState<'nav' | 'profile' | null>(null);
  const [query, setQuery] = useState('');
  const entries = useEntries(role);
  const waiting = useSyncExternalStore(subscribeQueue, getQueueCount, () => 0);
  useEffect(() => { void refreshQueueCount(userId); }, [userId]);

  const q = query.trim().toLowerCase();
  const results = q ? entries.filter((e) => e.title.toLowerCase().includes(q) || e.area.toLowerCase().includes(q)).slice(0, 6) : [];
  const close = () => setMenu(null);

  return (
    <div className="relative flex min-h-screen flex-col text-white" style={{ background: BG }}>
      <div className="pointer-events-none absolute inset-0 bg-black/10" aria-hidden="true" />

      <header className="relative z-20 flex h-16 items-center justify-between px-3 sm:px-6">
        <div className="relative">
          <button className={iconBtn} aria-label="Open menu" aria-expanded={menu === 'nav'} onClick={() => setMenu(menu === 'nav' ? null : 'nav')}>
            <Menu size={24} strokeWidth={1.75} />
          </button>
          {menu === 'nav' && (
            <Popover onClose={close} align="left">
              {apps.map((a) => (
                <Link key={a.slug} href={a.href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-accent" onClick={close}>
                  <a.icon size={18} strokeWidth={1.75} className="text-primary" />{a.name}
                </Link>
              ))}
              <div className="my-1 border-t border-border" />
              <Link href="/management/settings" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-accent" onClick={close}>
                <Settings size={18} strokeWidth={1.75} className="text-primary" />Settings
              </Link>
            </Popover>
          )}
        </div>

        <h1 className="absolute left-1/2 -translate-x-1/2 text-xl font-extrabold uppercase tracking-tight drop-shadow sm:text-2xl">Workspace</h1>

        <div className="flex items-center gap-1">
          {waiting > 0 && (
            <Link href="/field" role="status" className="mr-2 rounded-full bg-gold px-2.5 py-1 text-xs font-semibold text-primary-deep">{waiting} waiting to send</Link>
          )}
          {/* Notifications and messages arrive in a later phase — shown, not yet active. */}
          <button className={`${iconBtn} cursor-not-allowed opacity-80`} aria-label="Notifications (coming soon)" aria-disabled="true" title="Notifications — coming soon">
            <Bell size={22} strokeWidth={1.75} />
          </button>
          <button className={`${iconBtn} cursor-not-allowed opacity-80`} aria-label="Messages (coming soon)" aria-disabled="true" title="Messages — coming soon">
            <MessageCircle size={22} strokeWidth={1.75} />
          </button>
          <div className="relative">
            <button className="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-white text-primary-deep shadow" aria-label="Profile" aria-expanded={menu === 'profile'} onClick={() => setMenu(menu === 'profile' ? null : 'profile')}>
              <User size={18} strokeWidth={2} />
            </button>
            {menu === 'profile' && (
              <Popover onClose={close} align="right">
                <div className="px-3 py-2">
                  <p className="truncate text-sm font-semibold">{name}</p>
                  <p className="text-xs capitalize text-muted-foreground">{role.replace('_', ' ')}</p>
                </div>
                <div className="my-1 border-t border-border" />
                <Link href="/management/settings" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-accent" onClick={close}>
                  <Settings size={18} strokeWidth={1.75} className="text-primary" />My account
                </Link>
                <form action="/auth/signout" method="post" onSubmit={() => { if ('caches' in window) void caches.delete('mpingo-shell-v1'); }}>
                  <button type="submit" className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-accent">
                    <LogOut size={18} strokeWidth={1.75} className="text-primary" />Sign out
                  </button>
                </form>
              </Popover>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 flex-col items-center px-4 pb-24 pt-[8vh] sm:pt-[11vh]">
        <form
          role="search"
          className="relative w-full max-w-xs"
          onSubmit={(e) => { e.preventDefault(); if (results[0]) router.push(results[0].href); }}
        >
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/80" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search pages"
            className="h-10 w-full rounded-full border border-white/70 bg-white/5 pl-10 pr-4 text-sm text-white placeholder:text-white/70 outline-none transition-colors focus:border-white focus:bg-white/15"
          />
          {q && (
            <ul className="absolute left-0 right-0 top-12 z-30 overflow-hidden rounded-2xl border border-border bg-white p-1.5 text-foreground shadow-xl">
              {results.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">Nothing found</li>}
              {results.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-accent">
                    <r.icon size={16} strokeWidth={1.75} className="text-primary" />
                    <span className="flex-1 truncate font-medium">{r.title}</span>
                    <span className="text-xs text-muted-foreground">{r.area}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </form>

        <div className="mt-12 w-full max-w-3xl sm:mt-16">{children}</div>
      </main>

      <footer className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between px-4 pb-4 sm:px-6">
        <OnlineStatus tone="light" />
        <p className="text-[10px] font-medium uppercase tracking-[0.32em] text-white/80 sm:text-[11px]">Mpingo Restoration Initiative</p>
      </footer>
    </div>
  );
}
