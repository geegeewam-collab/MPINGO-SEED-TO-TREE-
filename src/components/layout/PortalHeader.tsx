"use client";
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import InboxLink from './InboxLink';
import { MriBadge } from '@/components/brand/Logo';

const TABS = [
  { href: '/portal', label: 'Overview', exact: true },
  { href: '/portal/requests', label: 'My requests' },
  { href: '/portal/distributions', label: 'Deliveries' },
  { href: '/portal/reports', label: 'Survival reports' },
  { href: '/portal/messages', label: 'Messages' },
];

export function PortalHeader({ name }: { name: string }) {
  const path = usePathname();
  return (
    <header className="bg-primary-deep text-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/portal" className="flex items-center gap-3"><MriBadge size={34} /><span className="text-sm font-semibold leading-tight">Mpingo<br /><span className="font-normal text-white/70">Partner portal</span></span></Link>
        <div className="flex items-center gap-3">
          <InboxLink href="/portal/messages" />
          <span className="hidden max-w-[10rem] truncate text-sm sm:inline">{name}</span>
          <form action="/auth/signout" method="post"><button type="submit" className="rounded-lg border border-white/50 px-3 py-1.5 text-sm font-medium hover:bg-white/15">Sign out</button></form>
        </div>
      </div>
      <nav aria-label="Portal" className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 sm:px-6">
        {TABS.map((t) => {
          const on = t.exact ? path === t.href : path === t.href || path.startsWith(t.href + '/');
          return <Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined} className={cn('whitespace-nowrap rounded-t-lg px-4 py-2 text-sm font-medium', on ? 'bg-background text-foreground' : 'text-white/80 hover:bg-white/10')}>{t.label}</Link>;
        })}
      </nav>
    </header>
  );
}
