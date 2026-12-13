import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowRight, MapPin, ShieldCheck } from 'lucide-react';
import { PublicShell } from '@/components/layout/PublicChrome';
import { calculateSurvivalMetrics } from '@/lib/calculations/survival';
import { copy, type Lang } from '@/lib/i18n';
import { createClient } from '@/lib/supabase/server';

export const instant = false;
export const metadata = { title: 'Our progress' };

interface Progress {
  as_of: string;
  recorded: {
    source_trees_verified: number | null; seed_lots: number | null; nurseries: number | null;
    seedlings_grown: number | null; seedlings_received: number | null; trees_reported_planted: number | null;
    planting_events: number | null; counties: string[]; species: string[];
  };
  verified: {
    checks: number; last_check: string; planted_in_checked: number;
    alive: number; dead: number; unresolved: number; uninspected: number;
  } | null;
  groves: { slug: string; title: string; sponsor_name: string | null; county: string | null }[];
}

async function load(): Promise<Progress | null> {
  try {
    const sb = await createClient();
    const { data, error } = await sb.rpc('public_progress');
    return error || !data ? null : (data as Progress);
  } catch {
    return null;
  }
}

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

export default async function ProgressPage() {
  const lang: Lang = (await cookies()).get('lang')?.value === 'sw' ? 'sw' : 'en';
  const t = copy[lang].progress;
  const locale = lang === 'sw' ? 'sw-KE' : 'en-GB';
  const num = (n: number) => n.toLocaleString(locale);
  const date = (d: string) => new Date(d).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

  const p = await load();
  const r = p?.recorded;
  const v = p?.verified ?? null;
  const m = v ? calculateSurvivalMetrics(v.planted_in_checked, v.alive, v.dead, v.unresolved, v.uninspected) : null;

  const figures: [keyof typeof t.figs, number | null | undefined][] = [
    ['sourceTrees', r?.source_trees_verified], ['seedLots', r?.seed_lots], ['nurseries', r?.nurseries],
    ['seedlingsGrown', r?.seedlings_grown], ['seedlingsReceived', r?.seedlings_received], ['reportedPlanted', r?.trees_reported_planted],
  ];

  return (
    <PublicShell lang={lang}>
      <main className="mx-auto max-w-5xl space-y-14 px-5 py-12 sm:py-16">
        <header className="max-w-3xl">
          <h1 className="font-serif text-4xl leading-tight sm:text-5xl">{t.title}</h1>
          <p className="mt-4 text-lg text-muted-foreground">{t.intro}</p>
          {p && <p className="mt-3 text-xs text-muted-foreground">{t.updated}: {date(p.as_of)}</p>}
        </header>

        {/* Recorded */}
        <section aria-labelledby="recorded">
          <h2 id="recorded" className="font-serif text-2xl sm:text-3xl">{t.recorded.title}</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t.recorded.note}</p>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {figures.map(([key, value]) => {
              const [label, definition] = t.figs[key];
              return (
                <div key={key} className="rounded-2xl border bg-surface p-5">
                  <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
                  <dd className="mt-2">
                    {value != null
                      ? <span className="font-serif text-4xl text-primary">{num(value)}</span>
                      : <span className="text-sm text-muted-foreground">{t.notYet}</span>}
                  </dd>
                  <p className="mt-3 text-xs text-muted-foreground">{definition}</p>
                </div>
              );
            })}
          </dl>
        </section>

        {/* Where */}
        <section aria-labelledby="where" className="rounded-2xl border bg-surface p-6 sm:p-8">
          <h2 id="where" className="flex items-center gap-2 font-serif text-2xl"><MapPin size={22} className="text-primary" aria-hidden="true" />{t.where.title}</h2>
          {r && (r.counties.length > 0 || r.species.length > 0) ? (
            <div className="mt-5 grid gap-6 sm:grid-cols-2">
              <div>
                <h3 className="text-sm font-medium text-muted-foreground">{t.where.counties}</h3>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {r.counties.map((c) => <li key={c} className="rounded-full bg-sage px-3 py-1 text-sm">{c}</li>)}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-medium text-muted-foreground">{t.where.species}</h3>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {r.species.map((s) => <li key={s} className="rounded-full bg-sage px-3 py-1 text-sm italic">{s}</li>)}
                </ul>
              </div>
            </div>
          ) : <p className="mt-3 text-sm text-muted-foreground">{t.where.none}</p>}
        </section>

        {/* Verified */}
        <section aria-labelledby="verified" className="rounded-2xl bg-primary-deep p-6 text-white sm:p-10">
          <h2 id="verified" className="flex items-center gap-2 font-serif text-2xl sm:text-3xl"><ShieldCheck size={26} className="text-gold" aria-hidden="true" />{t.verified.title}</h2>
          <p className="mt-2 max-w-2xl text-sm text-white/80">{t.verified.note}</p>
          {v && m ? (
            <>
              <dl className="mt-8 grid gap-8 sm:grid-cols-2">
                <div>
                  <dt className="text-sm text-white/80">{t.verified.headline}</dt>
                  <dd className="mt-1 font-serif text-5xl">{m.survivalAmongClassified == null ? t.notYet : `${Math.round(m.survivalAmongClassified)}%`}</dd>
                </div>
                <div>
                  <dt className="text-sm text-white/80">{t.verified.coverage}</dt>
                  <dd className="mt-1 font-serif text-5xl">{m.assessmentCoverage == null ? t.notYet : `${Math.round(m.assessmentCoverage)}%`}</dd>
                  <p className="mt-1 text-xs text-white/70">{t.verified.coverageNote}</p>
                </div>
              </dl>
              <p className="mt-6 text-sm text-white/80">
                {fill(t.verified.breakdown, { alive: num(v.alive), dead: num(v.dead), unresolved: num(v.unresolved), uninspected: num(v.uninspected) })}
              </p>
              <p className="mt-1 text-xs text-white/70">{fill(t.verified.checks, { n: num(v.checks), date: date(v.last_check) })}</p>
            </>
          ) : (
            <div className="mt-8 rounded-xl border border-dashed border-white/30 p-5">
              <p className="font-semibold">{t.verified.awaitingTitle}</p>
              <p className="mt-1 text-sm text-white/80">{t.verified.awaitingBody}</p>
            </div>
          )}
        </section>

        {/* Groves */}
        <section aria-labelledby="groves">
          <h2 id="groves" className="font-serif text-2xl sm:text-3xl">{t.groves.title}</h2>
          {p && p.groves.length > 0 ? (
            <ul className="mt-6 grid gap-4 sm:grid-cols-2">
              {p.groves.map((g) => (
                <li key={g.slug}>
                  <Link href={`/groves/${g.slug}`} className="group flex h-full flex-col rounded-2xl border bg-surface p-5 transition-colors hover:border-primary">
                    <span className="text-lg font-semibold">{g.title}</span>
                    <span className="mt-1 flex-1 text-sm text-muted-foreground">
                      {[g.county, g.sponsor_name ? `${t.groves.supportedBy} ${g.sponsor_name}` : null].filter(Boolean).join(' · ')}
                    </span>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">{t.groves.view}<ArrowRight size={16} className="transition-transform group-hover:translate-x-1" aria-hidden="true" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-muted-foreground">{t.groves.empty}</p>}
        </section>

        <p className="border-t pt-6 text-sm">
          <span className="text-muted-foreground">{t.how.title}: </span>
          <Link href="/verification" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">{t.how.link}<ArrowRight size={16} aria-hidden="true" /></Link>
        </p>
      </main>
    </PublicShell>
  );
}
