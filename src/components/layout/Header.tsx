"use client";
import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { subscribeQueue, getQueueCount, refreshQueueCount } from '@/lib/offline/db';
import { usePathname } from 'next/navigation';
import { Menu, Wifi, WifiOff, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { locate } from './nav';
import NotificationBell from './NotificationBell';
import InboxLink from './InboxLink';

function subscribe(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => { window.removeEventListener('online', cb); window.removeEventListener('offline', cb); };
}

interface HeaderProps { name: string; role: string; userId: string; onMenu: () => void; onCollapse: () => void }

export function Header({ name, role, userId, onMenu, onCollapse }: HeaderProps) {
  const waiting = useSyncExternalStore(subscribeQueue, getQueueCount, () => 0);
  useEffect(() => { void refreshQueueCount(userId); }, [userId]);
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const here = locate(usePathname());
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={cn('sticky top-0 z-20 flex h-16 items-center justify-between gap-4 px-4 text-white transition-colors duration-200 sm:px-6 lg:px-8', scrolled ? 'bg-primary-deep/90 shadow-sm backdrop-blur-md' : 'bg-transparent')}>
      <div className="flex min-w-0 items-center gap-3">
        <button onClick={onMenu} className="rounded-md p-2 text-white hover:bg-white/15 lg:hidden" aria-label="Open menu"><Menu size={20} /></button>
        <button onClick={onCollapse} className="hidden rounded-md p-2 text-white hover:bg-white/15 lg:block" aria-label="Collapse or expand navigation"><Menu size={18} /></button>
        {here && (
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm text-white/80">
            <span className="hidden sm:inline">{here.group}</span>
            <ChevronRight size={14} className="hidden sm:inline" />
            <span className="truncate font-medium text-white">{here.title}</span>
          </nav>
        )}
      </div>
      <div className="flex items-center gap-3">
        <span
          role="status"
          className={cn('flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', online ? 'bg-white/15 text-white' : 'bg-gold text-primary-deep')}
        >
          {online ? <Wifi size={12} /> : <WifiOff size={12} />}
          {online ? 'Online' : 'Offline'}
        </span>
        {waiting > 0 && <Link href="/field" className="rounded-full bg-gold px-2.5 py-1 text-xs font-medium text-primary-deep" role="status">{waiting} waiting to send</Link>}
        <InboxLink />
        <NotificationBell />
        <div className="hidden text-right sm:block">
          <p className="text-sm font-medium leading-none">{name}</p>
          <p className="mt-1 text-xs capitalize text-white/70">{role.replace('_', ' ')}</p>
        </div>
        <form action="/auth/signout" method="post" onSubmit={() => { if ('caches' in window) void caches.delete('mpingo-shell-v1'); }}>
          <button type="submit" className="rounded-lg border border-white/50 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/15">Sign out</button>
        </form>
      </div>
    </header>
  );
}
