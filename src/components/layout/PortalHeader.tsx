"use client";
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import InboxLink from './InboxLink';
import { MriBadge } from '@/components/brand/Logo';
import { copy } from '@/lib/i18n';
import { setLang, useLang } from './useLang';

const TABS = [
  { href: '/portal', key: 'overview', exact: true },
  { href: '/portal/requests', key: 'requests' },
  { href: '/portal/distributions', key: 'deliveries' },
  { href: '/portal/reports', key: 'reports' },
  { href: '/portal/messages', key: 'messages' },
] as const;

export function PortalHeader({ name }: { name: string }) {
  const path = usePathname();
  const lang = useLang();
  const t = copy[lang].portal;
  return (
    <header className="bg-primary-deep text-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/portal" className="flex items-center gap-3"><MriBadge size={34} /><span className="text-sm font-semibold leading-tight">Mpingo<br /><span className="font-normal text-white/70">{t.label}</span></span></Link>
        <div className="flex items-center gap-3">
          <InboxLink href="/portal/messages" />
          <div role="group" aria-label={t.language} className="flex overflow-hidden rounded-lg border border-white/40 text-xs font-semibold">
            {(['en', 'sw'] as const).map((l) => (
              <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => { if (l !== lang) { setLang(l); window.location.reload(); } }}
                className={cn('px-2 py-1', lang === l ? 'bg-white text-primary-deep' : 'text-white hover:bg-white/15')}>{l.toUpperCase()}</button>
            ))}
          </div>
          <span className="hidden max-w-[10rem] truncate text-sm sm:inline">{name}</span>
          <form action="/auth/signout" method="post"><button type="submit" className="rounded-lg border border-white/50 px-3 py-1.5 text-sm font-medium hover:bg-white/15">{t.signOut}</button></form>
        </div>
      </div>
      <nav aria-label="Portal" className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 sm:px-6">
        {TABS.map((tab) => {
          const on = 'exact' in tab ? path === tab.href : path === tab.href || path.startsWith(tab.href + '/');
          return <Link key={tab.href} href={tab.href} aria-current={on ? 'page' : undefined} className={cn('whitespace-nowrap rounded-t-lg px-4 py-2 text-sm font-medium', on ? 'bg-background text-foreground' : 'text-white/80 hover:bg-white/10')}>{t[tab.key]}</Link>;
        })}
      </nav>
    </header>
  );
}
