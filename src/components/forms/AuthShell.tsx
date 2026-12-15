import Link from 'next/link';
import { MriLogo } from '@/components/brand/Logo';
import { brand } from '@/lib/brand';
import { JOURNAL_HERO_BG } from '@/lib/atmosphere';

/** The two-column frame used by sign-in, sign-up and account setup. */
export function AuthShell({ headline, sub, children }: { headline: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen bg-[#EEF5EA] lg:grid-cols-2">
      <aside className="flex flex-col justify-between p-6 text-white sm:p-10 lg:p-14" style={{ background: JOURNAL_HERO_BG }}>
        <Link href="/" className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#A6DC5A] hover:underline">{brand.name}</Link>
        <div className="my-10 max-w-md lg:my-0">
          <div className="hidden rounded-3xl bg-parchment p-6 lg:block"><MriLogo priority className="mx-auto h-auto w-full" /></div>
          <p className="text-[clamp(2rem,6vw,3.25rem)] font-light leading-[1.02] tracking-tight lg:mt-10">{headline}</p>
          <p className="mt-4 text-base text-white/75">{sub}</p>
        </div>
        <p className="hidden text-sm text-white/60 lg:block">Restoring Mpingo, growing value</p>
      </aside>
      <main className="flex items-center justify-center p-6 sm:p-10">{children}</main>
    </div>
  );
}

export function GoogleButton({ action, label }: { action: () => Promise<void>; label: string }) {
  return (
    <form action={action}>
      <button type="submit" className="flex w-full items-center justify-center gap-3 rounded-lg border bg-white px-4 py-3 text-sm font-semibold text-foreground hover:bg-accent">
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" /><path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3.1-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" /></svg>
        {label}
      </button>
    </form>
  );
}
