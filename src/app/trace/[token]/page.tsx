import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { calculateSurvivalMetrics } from '@/lib/calculations/survival';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PublicShell } from '@/components/layout/PublicChrome';
import { MriBadge } from '@/components/brand/Logo';
import { brand } from '@/lib/brand';
import { JOURNAL_HERO_BG } from '@/lib/atmosphere';
import { ShareRow } from '@/components/modules/ShareRow';
import { germinationPercent } from '@/lib/germination';

export const instant = false;

/* ---------- Types matching public_trace() JSONB shape ---------- */

interface Photo { storage_path: string; caption: string | null }

interface SourceTree { species: string; county: string | null }

interface Collection {
  collection_date: string; county: string | null; quantity: number | null;
  unit: string | null; method: string | null; photos: Photo[];
}

interface NurseryBatch {
  nursery_name: string; nursery_county: string | null;
  seeds_sown: number | null; seedlings_produced: number | null;
  creation_date: string | null; photos: Photo[];
}

interface Distribution {
  quantity: number; unit: string;
  dispatch_date: string | null; status: string;
  site_name: string | null; site_county: string | null;
}

interface SurvivalCheck {
  inspection_date: string; alive: number; dead: number;
  unresolved: number; uninspected: number; photos: Photo[];
}

interface Planting {
  planting_date: string | null;
  species: string; quantity_planted: number;
  site_name: string | null; site_county: string | null;
  photos: Photo[]; latest_survival: SurvivalCheck | null;
}

interface Stats {
  total_source_trees: number; total_seedlings_produced: number;
  total_trees_reported_planted: number;
}

interface TraceData {
  reference: string; species: string; collection_date: string;
  quantity: number; unit: string; status: string;
  source_trees: SourceTree[]; collection: Collection | null;
  seed_lot_photos: Photo[]; nursery: NurseryBatch[];
  distributions: Distribution[]; plantings: Planting[];
  stats: Stats;
}

/* ---------- Helpers ---------- */

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const fmtNum = (n: number) => n.toLocaleString('en-GB');

/** Collect every photo storage_path across all stages */
function collectPhotoPaths(t: TraceData): string[] {
  const paths: string[] = [];
  for (const p of t.seed_lot_photos) paths.push(p.storage_path);
  if (t.collection) for (const p of t.collection.photos) paths.push(p.storage_path);
  for (const nb of t.nursery) for (const p of nb.photos) paths.push(p.storage_path);
  for (const pl of t.plantings) {
    for (const p of pl.photos) paths.push(p.storage_path);
    if (pl.latest_survival) for (const p of pl.latest_survival.photos) paths.push(p.storage_path);
  }
  return paths;
}

/* ---------- Magazine vocabulary (shared with the public journal on the front page) ---------- */

const kicker = 'text-[11px] font-medium uppercase tracking-[0.18em]';

function PhotoFigures({ photos, urlMap, caption }: { photos: Photo[]; urlMap: Map<string, string>; caption?: string }) {
  const resolved = photos.filter((p) => urlMap.has(p.storage_path));
  if (resolved.length === 0) return null;
  return (
    <div className="mt-5 grid grid-cols-2 gap-3">
      {resolved.map((p, i) => (
        <figure key={i}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={urlMap.get(p.storage_path)!} alt={p.caption || caption || 'Evidence photograph'} className="aspect-[4/3] w-full object-cover" />
          <figcaption className="mt-1.5 text-xs text-muted-foreground">{p.caption || caption || 'Evidence photograph'}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** One chapter of the story: number and title in the margin, the record beside it. */
function Chapter({ n, title, done, children }: { n: string; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-4 border-t border-primary-deep/25 py-8 md:grid-cols-[11rem_1fr] md:gap-10">
      <div>
        <p className={`${kicker} ${done ? 'text-primary' : 'text-muted-foreground'}`}>{n}{done ? '' : ' · Not yet'}</p>
        <h2 className={`mt-2 font-serif text-2xl leading-tight ${done ? 'text-foreground' : 'text-muted-foreground'}`}>{title}</h2>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y divide-primary-deep/15 border-y border-primary-deep/15">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-6 py-2.5">
          <dt className="text-sm text-muted-foreground">{k}</dt>
          <dd className="text-right font-serif text-lg">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const Pending = ({ children }: { children: React.ReactNode }) => <p className="font-serif text-lg italic leading-relaxed text-muted-foreground">{children}</p>;

/* ---------- Page ---------- */

export default async function PublicTracePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('public_trace', { p_token: token });
  if (error || !data) notFound();
  const t = data as TraceData;
  // Optional: older databases do not have this function yet, in which case the line is simply left out.
  const { data: germ } = await supabase.rpc('public_trace_germination', { p_token: token });
  const germination = germinationPercent(germ as { sown: number; germinated: number } | null);

  // --- Sign the photos staff approved for public view (the evidence bucket is private) ---
  // The RPC returns only is_public photos; signing needs the server-only service client.
  const allPaths = collectPhotoPaths(t);
  const urlMap = new Map<string, string>();
  const admin = allPaths.length > 0 ? createAdminClient() : null;
  if (admin) {
    const { data: signed } = await admin.storage.from('evidence').createSignedUrls(allPaths, 3600);
    for (const s of signed ?? []) if (s.signedUrl && s.path) urlMap.set(s.path, s.signedUrl);
  }

  const hasCollection = !!t.collection;
  const hasNursery = t.nursery.length > 0;
  const hasDistribution = t.distributions.length > 0;
  const hasPlanting = t.plantings.length > 0;
  const hasSurvival = t.plantings.some((p) => p.latest_survival);
  const isKg = t.unit === 'kg';
  const treeCount = t.stats.total_source_trees;
  const standfirst = `${fmtNum(t.quantity)} ${isKg ? 'kg of seed' : 'seeds'} gathered from ${treeCount === 1 ? 'one source tree' : `${fmtNum(treeCount)} source trees`}${t.collection?.county ? ` in ${t.collection.county}` : ''}, recorded step by step by ${brand.name}.`;

  return (
    <PublicShell mobileBar={false} overlay>
      <main>
        {/* ═══ Cover ═══ */}
        <header className="text-white" style={{ background: JOURNAL_HERO_BG }}>
          <div className="mx-auto max-w-4xl px-4 pb-12 pt-28 sm:px-6 sm:pb-16 sm:pt-32">
            <div className="flex items-center gap-3">
              <MriBadge size={36} className="ring-1 ring-white/20" />
              <p className={`${kicker} text-[#A6DC5A]`}>Seed provenance record &middot; {brand.name}</p>
            </div>
            <p className="mt-8 font-serif text-xl italic text-white/70">{t.species}</p>
            <h1 className="mt-1 font-serif text-[clamp(2.6rem,10vw,5.5rem)] font-light leading-[0.95] tracking-tight">{t.reference}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <StatusBadge value={t.status} />
              {hasSurvival && <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium">Survival check verified</span>}
            </div>
            <p className="mt-6 max-w-2xl font-serif text-lg leading-relaxed text-white/85 sm:text-xl">{standfirst}</p>
          </div>
        </header>

        {/* ═══ The story, chapter by chapter ═══ */}
        <div className="mx-auto max-w-4xl px-4 pb-6 pt-4 sm:px-6">
          <Chapter n="01" title="The seed" done={hasCollection}>
            {hasCollection ? (
              <>
                <Facts rows={[
                  ['Collected', fmtDate(t.collection!.collection_date)],
                  ...(t.collection!.county ? [['County', t.collection!.county] as [string, React.ReactNode]] : []),
                  ...(t.collection!.method ? [['Method', <span key="m" className="capitalize">{t.collection!.method!.replace(/_/g, ' ')}</span>] as [string, React.ReactNode]] : []),
                  ...(t.source_trees.length > 0 ? [['Source trees', `${t.source_trees.length} recorded`] as [string, React.ReactNode]] : []),
                  ...(t.collection!.quantity ? [['Quantity', `${fmtNum(t.collection!.quantity!)} ${t.collection!.unit ?? ''}`] as [string, React.ReactNode]] : []),
                ]} />
                <PhotoFigures photos={t.collection!.photos} urlMap={urlMap} caption="Seed collection" />
                <PhotoFigures photos={t.seed_lot_photos} urlMap={urlMap} caption="Seed lot evidence" />
              </>
            ) : (
              <>
                <Pending>{t.collection_date ? `Collected on ${fmtDate(t.collection_date)}: ${fmtNum(t.quantity)} ${t.unit}.` : 'Collection details have not been published yet.'}</Pending>
                <PhotoFigures photos={t.seed_lot_photos} urlMap={urlMap} caption="Seed lot evidence" />
              </>
            )}
          </Chapter>

          <Chapter n="02" title="The nursery" done={hasNursery}>
            {hasNursery ? (
              <div className="space-y-8">
                {t.nursery.map((nb, i) => (
                  <div key={i}>
                    <p className="font-serif text-xl">{nb.nursery_name}</p>
                    {nb.nursery_county && <p className={`${kicker} mt-1 text-muted-foreground`}>{nb.nursery_county} County</p>}
                    <div className="mt-3">
                      <Facts rows={[
                        ...(nb.seeds_sown != null ? [['Seeds sown', fmtNum(nb.seeds_sown)] as [string, React.ReactNode]] : []),
                        ...(nb.seedlings_produced != null ? [['Seedlings produced', fmtNum(nb.seedlings_produced)] as [string, React.ReactNode]] : []),
                        ...(nb.creation_date ? [['Started', fmtDate(nb.creation_date)] as [string, React.ReactNode]] : []),
                      ]} />
                    </div>
                    <PhotoFigures photos={nb.photos} urlMap={urlMap} caption="Nursery" />
                  </div>
                ))}
              </div>
            ) : <Pending>Seedlings have not yet been grown from this seed lot.</Pending>}
            {hasNursery && germination && (
              <div className="mt-6">
                <Facts rows={[['Germination', `${germination.pct}% (${fmtNum(germination.germinated)} of ${fmtNum(germination.sown)} seeds sown)`]]} />
              </div>
            )}
          </Chapter>

          <Chapter n="03" title="On the road" done={hasDistribution}>
            {hasDistribution ? (
              <div className="space-y-8">
                {t.distributions.map((d, i) => (
                  <Facts key={i} rows={[
                    ['Seedlings sent', `${fmtNum(d.quantity)} ${d.unit}`],
                    ...(d.dispatch_date ? [['Dispatched', fmtDate(d.dispatch_date)] as [string, React.ReactNode]] : []),
                    ...(d.site_name ? [['Destination', `${d.site_name}${d.site_county ? `, ${d.site_county}` : ''}`] as [string, React.ReactNode]] : []),
                    ['Status', <StatusBadge key="s" value={d.status} />],
                  ]} />
                ))}
              </div>
            ) : <Pending>Seedlings have not yet been distributed for planting.</Pending>}
          </Chapter>

          <Chapter n="04" title="In the ground" done={hasPlanting}>
            {hasPlanting ? (
              <div className="space-y-8">
                {t.plantings.map((p, i) => (
                  <div key={i}>
                    <Facts rows={[
                      ['Trees planted (reported by grower)', fmtNum(p.quantity_planted)],
                      ...(p.planting_date ? [['Planted', fmtDate(p.planting_date)] as [string, React.ReactNode]] : []),
                      ...(p.site_name ? [['Site', `${p.site_name}${p.site_county ? `, ${p.site_county}` : ''}`] as [string, React.ReactNode]] : []),
                    ]} />
                    <PhotoFigures photos={p.photos} urlMap={urlMap} caption="Planting" />
                  </div>
                ))}
              </div>
            ) : <Pending>Trees have not yet been planted from this seed lot.</Pending>}
          </Chapter>

          <Chapter n="05" title="Did they survive?" done={hasSurvival}>
            {hasSurvival ? (
              <div className="space-y-8">
                {t.plantings.filter((p) => p.latest_survival).map((p, i) => {
                  const c = p.latest_survival!;
                  const m = calculateSurvivalMetrics(p.quantity_planted, c.alive, c.dead, c.unresolved, c.uninspected);
                  const pct = (n: number | null) => (n == null ? 'n/a' : `${Math.round(n)}%`);
                  return (
                    <div key={i}>
                      {p.site_name && <p className={`${kicker} mb-2 text-muted-foreground`}>{p.site_name}</p>}
                      <p className="font-serif text-6xl font-light leading-none text-primary-deep">{pct(m.survivalAmongClassified)}</p>
                      <p className="mt-2 text-sm text-muted-foreground">alive among the trees that could be classified at the field check on {fmtDate(c.inspection_date)}</p>
                      <div className="mt-4">
                        <Facts rows={[['Trees assessed', `${pct(m.assessmentCoverage)} of those planted`]]} />
                      </div>
                      <p className="mt-3 text-xs text-muted-foreground">
                        {fmtNum(c.alive)} alive, {fmtNum(c.dead)} dead, {fmtNum(c.unresolved)} could not be confirmed, {fmtNum(c.uninspected)} not inspected. Reviewed by a second person before publication.
                      </p>
                      <PhotoFigures photos={c.photos} urlMap={urlMap} caption="Field check" />
                    </div>
                  );
                })}
              </div>
            ) : <Pending>No verified survival checks have been published yet.</Pending>}
          </Chapter>

          <div className="border-t border-primary-deep/25 py-6"><ShareRow title={`Seed lot ${t.reference}: ${t.species}`} /></div>

          {/* Colophon */}
          <footer className="border-t border-primary-deep/25 py-8">
            <p className={`${kicker} text-primary`}>About this record</p>
            <p className="mt-3 max-w-2xl font-serif text-base leading-relaxed text-foreground/80">
              Seed, nursery and planting figures are recorded by {brand.name} and its growers. Survival results appear only after a second person has reviewed the field check. Exact places are never published, to protect source trees and growers.
            </p>
          </footer>
        </div>
      </main>
    </PublicShell>
  );
}
