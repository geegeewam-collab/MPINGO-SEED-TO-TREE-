"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import { MriBadge } from '@/components/brand/Logo';
import { brand, whatsappLink } from '@/lib/brand';
import { copy, type Lang } from '@/lib/i18n';
import { setLang, useLang } from './useLang';
import { JOURNAL_HERO_BG } from '@/lib/atmosphere';

const primary = 'inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90';
const outlined = 'inline-flex items-center justify-center rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-accent';

function LangToggle({ lang }: { lang: Lang }) {
  // A full reload is the one reliable way to make the server-rendered page pick up the new language cookie.
  const pick = (next: Lang) => { if (next !== lang) { setLang(next); window.location.reload(); } };
  return (
    <div role="group" aria-label={copy[lang].nav.language} className="flex overflow-hidden rounded-lg border border-white/40 text-sm font-semibold">
      {(['en', 'sw'] as const).map((l) => (
        <button key={l} type="button" onClick={() => pick(l)} aria-pressed={lang === l} lang={l}
          className={`px-2.5 py-1.5 ${lang === l ? 'bg-white text-primary-deep' : 'text-white hover:bg-white/15'}`}>{l === 'en' ? 'EN' : 'SW'}</button>
      ))}
    </div>
  );
}

const headerPrimary = 'inline-flex items-center justify-center rounded-lg bg-white px-4 py-2 text-sm font-semibold text-primary-deep hover:bg-white/90';
const headerOutlined = 'inline-flex items-center justify-center rounded-lg border border-white/50 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15';

/**
 * Overlay (page has a green hero under it): transparent at the top, translucent green with blur once scrolled.
 * Not overlay: a solid green bar that turns translucent on scroll. Text is always white on green, so it stays readable.
 */
export function PublicHeader({ lang: initial, overlay = false }: { lang?: Lang; overlay?: boolean }) {
  const lang = useLang(initial);
  const t = copy[lang].nav;
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const link = 'text-white/90 hover:text-white hover:underline underline-offset-4';
  const bg = scrolled ? 'bg-primary-deep/80 shadow-sm backdrop-blur-md' : overlay ? 'bg-transparent' : 'bg-primary-deep';
  return (
    <header className={`sticky top-0 z-30 text-white transition-colors duration-200 ${overlay ? '-mb-16' : ''} ${bg}`}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-5">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          <MriBadge size={40} />
          <span className="min-w-0 truncate font-serif text-base leading-tight sm:text-xl">{brand.name}</span>
        </Link>
        <nav aria-label={t.menu} className="flex items-center gap-5 text-sm font-medium">
          <Link href="/#journey" className={`hidden lg:inline ${link}`}>{t.how}</Link>
          <Link href="/progress" className={`hidden md:inline ${link}`}>{t.progress}</Link>
          <Link href="/resources" className={`hidden md:inline ${link}`}>{t.library}</Link>
          <Link href="/seed-requests/new" className={`hidden md:inline ${link}`}>{t.request}</Link>
          <LangToggle lang={lang} />
          <Link href="/join" className={`max-md:hidden ${headerPrimary}`}>{t.join}</Link>
          <Link href="/login" className={`max-md:hidden ${headerOutlined}`}>{t.signIn}</Link>
        </nav>
      </div>
    </header>
  );
}

/** Green page opener shared by every public page; sits under an overlay header (hence the top padding). */
export function PublicHero({ kicker, title, intro, width = 'max-w-5xl', children }: { kicker?: string; title: string; intro?: string; width?: string; children?: React.ReactNode }) {
  return (
    <section className="text-white" style={{ background: JOURNAL_HERO_BG }}>
      <div className={`mx-auto ${width} px-4 pb-10 pt-28 sm:px-6 sm:pb-14 sm:pt-32`}>
        {kicker && <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#A6DC5A]">{kicker}</p>}
        <h1 className="mt-3 text-[clamp(2.2rem,7.5vw,4.5rem)] font-light leading-[0.98] tracking-tight">{title}</h1>
        {intro && <p className="mt-5 max-w-2xl text-base text-white/75 sm:text-lg">{intro}</p>}
        {children}
      </div>
    </section>
  );
}

// Phone users: the three things people come to do, always in reach.
export function MobileBar({ lang: initial }: { lang?: Lang }) {
  const lang = useLang(initial);
  const t = copy[lang];
  const wa = whatsappLink();
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-surface md:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <div className="mx-auto flex max-w-xl items-center gap-2 px-3 py-2.5">
        <Link href="/join" className={`${primary} flex-1`}>{t.nav.join}</Link>
        <Link href="/seed-requests/new" className={`${outlined} flex-1`}>{t.nav.request}</Link>
        <Link href="/login" className={`${outlined} flex-1`}>{t.nav.signIn}</Link>
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={t.bar.whatsapp} className={`${outlined} px-3`}><MessageCircle size={18} /></a>}
      </div>
    </div>
  );
}

export function PublicFooter({ lang: initial }: { lang?: Lang }) {
  const lang = useLang(initial);
  const t = copy[lang];
  const wa = whatsappLink();
  return (
    <footer className="bg-primary-deep pb-20 text-white md:pb-0">
      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-10 text-sm md:grid-cols-[1fr_auto]">
        <div className="max-w-md">
          <p className="font-serif text-lg">{t.footer.rights}</p>
          <p className="mt-1 text-white/90">{t.tagline}</p>
          <p className="mt-3 text-white/65">{t.footer.location} {t.footer.privacy}</p>
        </div>
        <div className="flex flex-col gap-2 md:items-end">
          {brand.email && <a href={`mailto:${brand.email}`} className="font-medium text-[#A6DC5A] hover:underline">{brand.email}</a>}
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="font-medium text-[#A6DC5A] hover:underline">{t.footer.whatsapp}</a>}
          <Link href="/verification" className="text-white/90 hover:underline">{t.trust.link}</Link>
        </div>
      </div>
    </footer>
  );
}

export function PublicShell({ lang, mobileBar = true, overlay = false, children }: { lang?: Lang; mobileBar?: boolean; overlay?: boolean; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#EEF5EA]">
      <PublicHeader lang={lang} overlay={overlay} />
      {children}
      <PublicFooter lang={lang} />
      {mobileBar && <MobileBar lang={lang} />}
    </div>
  );
}
