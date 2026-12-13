import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { calculateSurvivalMetrics } from '@/lib/calculations/survival';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PublicShell } from '@/components/layout/PublicChrome';
import { MriBadge } from '@/components/brand/Logo';
import { brand } from '@/lib/brand';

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

/* ---------- Sub-components ---------- */

function StageIcon({ completed, icon }: { completed: boolean; icon: string }) {
  return (
    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg ${
      completed
        ? 'bg-primary text-white shadow-sm shadow-primary/25'
        : 'border-2 border-dashed border-muted-foreground/30 text-muted-foreground/40'
    }`}>
      {icon}
    </div>
  );
}

function TimelineConnector({ completed }: { completed: boolean }) {
  return (
    <div className={`ml-5 w-px grow ${
      completed ? 'bg-primary/30' : 'border-l border-dashed border-muted-foreground/20'
    }`} style={{ minHeight: '1.5rem' }} />
  );
}

function PhotoStrip({ photos, urlMap }: { photos: Photo[]; urlMap: Map<string, string> }) {
  const resolved = photos.filter(p => urlMap.has(p.storage_path));
  if (resolved.length === 0) return null;
  return (
    <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
      {resolved.map((p, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={i}
          src={urlMap.get(p.storage_path)!}
          alt={p.caption || 'Evidence photograph'}
          className="h-28 w-auto min-w-[7rem] rounded-xl border object-cover sm:h-36"
        />
      ))}
    </div>
  );
}

function StatCard({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="text-center">
      <p className="text-2xl font-semibold text-primary sm:text-3xl">{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {unit ? `${unit} ` : ''}{label}
      </p>
    </div>
  );
}

/* ---------- Page ---------- */

export default async function PublicTracePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('public_trace', { p_token: token });
  if (error || !data) notFound();
  const t = data as TraceData;

  // --- Sign the photos staff approved for public view (the evidence bucket is private) ---
  // The RPC returns only is_public photos; signing needs the server-only service client.
  const allPaths = collectPhotoPaths(t);
  const urlMap = new Map<string, string>();
  const admin = allPaths.length > 0 ? createAdminClient() : null;
  if (admin) {
    const { data: signed } = await admin.storage.from('evidence').createSignedUrls(allPaths, 3600);
    for (const s of signed ?? []) if (s.signedUrl && s.path) urlMap.set(s.path, s.signedUrl);
  }

  // --- Determine which stages have data ---
  const hasCollection = !!t.collection;
  const hasNursery = t.nursery.length > 0;
  const hasDistribution = t.distributions.length > 0;
  const hasPlanting = t.plantings.length > 0;
  const hasSurvival = t.plantings.some(p => p.latest_survival);
  
  return (
    <PublicShell mobileBar={false}>
      <main className="min-h-screen">
        {/* ═══ Hero ═══ */}
        <header className="bg-[var(--foreground)] px-4 pb-10 pt-8 text-[var(--background)]">
          <div className="mx-auto max-w-xl">
            <div className="flex items-center gap-3">
              <MriBadge size={40} className="ring-1 ring-white/20" />
              <div>
                <p className="text-xs font-medium uppercase tracking-wider opacity-70">Seed Provenance Record</p>
                <p className="text-xs opacity-50">{brand.name}</p>
              </div>
            </div>

            <div className="mt-6">
              <p className="font-serif text-sm italic opacity-60">{t.species}</p>
              <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
                {t.reference}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusBadge value={t.status} />
                {hasSurvival && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium">
                    <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    Survival check verified
                  </span>
                )}
              </div>
            </div>

            {/* Stats row */}
            <div className="mt-8 grid grid-cols-3 gap-4 rounded-2xl bg-white/10 px-4 py-5 backdrop-blur-sm">
              <StatCard label="seeds collected" value={fmtNum(t.quantity)} />
              <StatCard label="source trees" value={fmtNum(t.stats.total_source_trees)} />
              <StatCard label="seedlings grown" value={fmtNum(t.stats.total_seedlings_produced)} />
            </div>
          </div>
        </header>

        {/* ═══ Timeline ═══ */}
        <section className="px-4 pb-16 pt-10">
          <div className="mx-auto max-w-xl">
            <h2 className="mb-8 text-center font-serif text-xl text-muted-foreground">
              Restoration journey
            </h2>

            <div className="space-y-0">
              {/* --- Stage 1: Seed Collection --- */}
              <div className="flex gap-4">
                <div className="flex flex-col items-center">
                  <StageIcon completed={hasCollection} icon="🌱" />
                  <TimelineConnector completed={hasCollection} />
                </div>
                <div className="pb-8 pt-1.5">
                  <h3 className="font-semibold leading-tight">Seed Collection</h3>
                  {hasCollection ? (
                    <div className="mt-2 rounded-2xl border bg-surface p-4">
                      <dl className="space-y-2 text-sm">
                        <div className="flex justify-between gap-4">
                          <dt className="text-muted-foreground">Date</dt>
                          <dd className="text-right font-medium">{fmtDate(t.collection!.collection_date)}</dd>
                        </div>
                        {t.collection!.county && (
                          <div className="flex justify-between gap-4">
                            <dt className="text-muted-foreground">County</dt>
                            <dd className="text-right font-medium">{t.collection!.county}</dd>
                          </div>
                        )}
                        {t.collection!.method && (
                          <div className="flex justify-between gap-4">
                            <dt className="text-muted-foreground">Method</dt>
                            <dd className="text-right font-medium capitalize">{t.collection!.method.replace(/_/g, ' ')}</dd>
                          </div>
                        )}
                        {t.source_trees.length > 0 && (
                          <div className="flex justify-between gap-4">
                            <dt className="text-muted-foreground">Source trees</dt>
                            <dd className="text-right font-medium">{t.source_trees.length} recorded</dd>
                          </div>
                        )}
                        {t.collection!.quantity && (
                          <div className="flex justify-between gap-4">
                            <dt className="text-muted-foreground">Quantity</dt>
                            <dd className="text-right font-medium">
                              {fmtNum(t.collection!.quantity)} {t.collection!.unit}
                            </dd>
                          </div>
                        )}
                      </dl>
                      <PhotoStrip photos={t.collection!.photos} urlMap={urlMap} />
                      {t.seed_lot_photos.length > 0 && (
                        <>
                          <p className="mt-3 text-xs font-medium text-muted-foreground">Seed lot evidence</p>
                          <PhotoStrip photos={t.seed_lot_photos} urlMap={urlMap} />
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="mt-2 rounded-2xl border border-dashed p-4">
                      <p className="text-sm text-muted-foreground">
                        {t.collection_date
                          ? `Collected on ${fmtDate(t.collection_date)}: ${fmtNum(t.quantity)} ${t.unit}`
                          : 'Collection details have not been published yet.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* --- Stage 2: Nursery --- */}
              <div className="flex gap-4">
                <div className="flex flex-col items-center">
                  <StageIcon completed={hasNursery} icon="🌿" />
                  <TimelineConnector completed={hasNursery} />
                </div>
                <div className="pb-8 pt-1.5">
                  <h3 className="font-semibold leading-tight">Nursery Production</h3>
                  {hasNursery ? (
                    <div className="mt-2 space-y-3">
                      {t.nursery.map((nb, i) => (
                        <div key={i} className="rounded-2xl border bg-surface p-4">
                          <p className="text-sm font-medium">{nb.nursery_name}</p>
                          {nb.nursery_county && (
                            <p className="text-xs text-muted-foreground">{nb.nursery_county} County</p>
                          )}
                          <dl className="mt-2 space-y-2 text-sm">
                            {nb.seeds_sown != null && (
                              <div className="flex justify-between gap-4">
                                <dt className="text-muted-foreground">Seeds sown</dt>
                                <dd className="text-right font-medium">{fmtNum(nb.seeds_sown)}</dd>
                              </div>
                            )}
                            {nb.seedlings_produced != null && (
                              <div className="flex justify-between gap-4">
                                <dt className="text-muted-foreground">Seedlings produced</dt>
                                <dd className="text-right font-medium">{fmtNum(nb.seedlings_produced)}</dd>
                              </div>
                            )}
                            {nb.creation_date && (
                              <div className="flex justify-between gap-4">
                                <dt className="text-muted-foreground">Started</dt>
                                <dd className="text-right font-medium">{fmtDate(nb.creation_date)}</dd>
                              </div>
                            )}
                          </dl>
                          <PhotoStrip photos={nb.photos} urlMap={urlMap} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-2 rounded-2xl border border-dashed p-4">
                      <p className="text-sm text-muted-foreground">Seedlings have not yet been grown from this seed lot.</p>
                    </div>
                  )}
                </div>
              </div>

              {/* --- Stage 3: Distribution --- */}
              <div className="flex gap-4">
                <div className="flex flex-col items-center">
                  <StageIcon completed={hasDistribution} icon="🚛" />
                  <TimelineConnector completed={hasDistribution} />
                </div>
                <div className="pb-8 pt-1.5">
                  <h3 className="font-semibold leading-tight">Distribution</h3>
                  {hasDistribution ? (
                    <div className="mt-2 space-y-3">
                      {t.distributions.map((d, i) => (
                        <div key={i} className="rounded-2xl border bg-surface p-4">
                          <dl className="space-y-2 text-sm">
                            <div className="flex justify-between gap-4">
                              <dt className="text-muted-foreground">Quantity</dt>
                              <dd className="text-right font-medium">{fmtNum(d.quantity)} {d.unit}</dd>
                            </div>
                            {d.dispatch_date && (
                              <div className="flex justify-between gap-4">
                                <dt className="text-muted-foreground">Dispatched</dt>
                                <dd className="text-right font-medium">{fmtDate(d.dispatch_date)}</dd>
                              </div>
                            )}
                            {d.site_name && (
                              <div className="flex justify-between gap-4">
                                <dt className="text-muted-foreground">Destination</dt>
                                <dd className="text-right font-medium">{d.site_name}{d.site_county ? `, ${d.site_county}` : ''}</dd>
                              </div>
                            )}
                            <div className="flex justify-between gap-4">
                              <dt className="text-muted-foreground">Status</dt>
                              <dd className="text-right"><StatusBadge value={d.status} /></dd>
                            </div>
                          </dl>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-2 rounded-2xl border border-dashed p-4">
                      <p className="text-sm text-muted-foreground">Seedlings have not yet been distributed for planting.</p>
                    </div>
                  )}
                </div>
              </div>

              {/* --- Stage 4: Planting --- */}
              <div className="flex gap-4">
                <div className="flex flex-col items-center">
                  <StageIcon completed={hasPlanting} icon="🌳" />
                  <TimelineConnector completed={hasPlanting && hasSurvival} />
                </div>
                <div className="pb-8 pt-1.5">
                  <h3 className="font-semibold leading-tight">Planting</h3>
                  {hasPlanting ? (
                    <div className="mt-2 space-y-3">
                      {t.plantings.map((p, i) => (
                        <div key={i} className="rounded-2xl border bg-surface p-4">
                          <dl className="space-y-2 text-sm">
                            <div className="flex justify-between gap-4">
                              <dt className="text-muted-foreground">Trees planted <span className="text-xs">(reported by grower)</span></dt>
                              <dd className="text-right font-medium">{fmtNum(p.quantity_planted)}</dd>
                            </div>
                            {p.planting_date && (
                              <div className="flex justify-between gap-4">
                                <dt className="text-muted-foreground">Planted</dt>
                                <dd className="text-right font-medium">{fmtDate(p.planting_date)}</dd>
                              </div>
                            )}
                            {p.site_name && (
                              <div className="flex justify-between gap-4">
                                <dt className="text-muted-foreground">Site</dt>
                                <dd className="text-right font-medium">{p.site_name}{p.site_county ? `, ${p.site_county}` : ''}</dd>
                              </div>
                            )}
                          </dl>
                          <PhotoStrip photos={p.photos} urlMap={urlMap} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-2 rounded-2xl border border-dashed p-4">
                      <p className="text-sm text-muted-foreground">Trees have not yet been planted from this seed lot.</p>
                    </div>
                  )}
                </div>
              </div>

              {/* --- Stage 5: Survival Monitoring --- */}
              <div className="flex gap-4">
                <div className="flex flex-col items-center">
                  <StageIcon completed={hasSurvival} icon="📊" />
                </div>
                <div className="pt-1.5">
                  <h3 className="font-semibold leading-tight">Survival Monitoring</h3>
                  {hasSurvival ? (
                    <div className="mt-2 space-y-3">
                      {t.plantings.filter(p => p.latest_survival).map((p, i) => (
                        <div key={i} className="rounded-2xl border bg-surface p-4">
                          {p.site_name && (
                            <p className="mb-2 text-xs font-medium text-muted-foreground">{p.site_name}</p>
                          )}
                          {(() => {
                            const c = p.latest_survival!;
                            const m = calculateSurvivalMetrics(p.quantity_planted, c.alive, c.dead, c.unresolved, c.uninspected);
                            const pct = (n: number | null) => (n == null ? 'n/a' : `${Math.round(n)}%`);
                            return (
                              <>
                                <dl className="space-y-2 text-sm">
                                  <div className="flex justify-between gap-4">
                                    <dt className="text-muted-foreground">Field check</dt>
                                    <dd className="text-right font-medium">{fmtDate(c.inspection_date)}</dd>
                                  </div>
                                  <div className="flex justify-between gap-4">
                                    <dt className="text-muted-foreground">Alive among trees classified</dt>
                                    <dd className="text-right font-semibold text-primary">{pct(m.survivalAmongClassified)}</dd>
                                  </div>
                                  <div className="flex justify-between gap-4">
                                    <dt className="text-muted-foreground">Trees assessed</dt>
                                    <dd className="text-right font-medium">{pct(m.assessmentCoverage)} of those planted</dd>
                                  </div>
                                </dl>
                                <p className="mt-3 text-xs text-muted-foreground">
                                  {fmtNum(c.alive)} alive, {fmtNum(c.dead)} dead, {fmtNum(c.unresolved)} could not be confirmed, {fmtNum(c.uninspected)} not inspected.
                                  Reviewed by a second person before publication.
                                </p>
                              </>
                            );
                          })()}
                          <PhotoStrip photos={p.latest_survival!.photos} urlMap={urlMap} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-2 rounded-2xl border border-dashed p-4">
                      <p className="text-sm text-muted-foreground">No verified survival checks have been published yet.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ═══ Trust Footer ═══ */}
        <footer className="border-t bg-surface px-4 py-8">
          <div className="mx-auto flex max-w-xl flex-col items-center gap-3 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold">What this page shows</p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                Seed, nursery and planting figures are recorded by {brand.name} and its growers. Survival results appear only after
                a second person has reviewed the field check. Exact places are never published, to protect source trees and growers.
              </p>
            </div>
          </div>
        </footer>
      </main>
    </PublicShell>
  );
}
