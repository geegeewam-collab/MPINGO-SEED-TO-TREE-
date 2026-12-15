import { createClient } from '@/lib/supabase/server';
import { PortalTitle, PortalEmpty, longDate } from '@/components/modules/PortalBits';
import { calculateSurvivalMetrics } from '@/lib/calculations/survival';
import { fmtPct } from '@/lib/queries';

export const instant = false;
type Row = Record<string, unknown>;

export default async function PortalReports() {
  const sb = await createClient();
  const { data, error } = await sb.rpc('portal_survival');
  const rows = (data ?? []) as Row[];
  return (
    <>
      <PortalTitle title="Survival reports" sub="How the trees from your deliveries are doing. Only checks that MRI has verified appear here." />
      {error && <p role="alert" className="rounded-lg border border-error/30 bg-white p-3 text-sm text-error">Your reports could not be loaded. The partner portal database update (migration 0036) may not have been applied.</p>}
      {rows.length === 0 && !error ? <PortalEmpty title="No verified reports yet" body="After your trees are planted, field staff check how many are alive. Each verified check shows up here." /> : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const m = calculateSurvivalMetrics(Number(r.planted), Number(r.alive), Number(r.dead), Number(r.unresolved), Number(r.uninspected));
            return (
              <li key={String(r.id)} className="rounded-xl border bg-surface p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="font-medium">{String(r.species)} <span className="font-mono text-xs text-muted-foreground">{String(r.planting_reference)}</span></p><p className="text-xs text-muted-foreground">Checked {longDate(String(r.inspection_date))} · planted {longDate(String(r.planting_date))}</p></div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
                  <div><p className="text-muted-foreground">Planted</p><p className="text-lg font-semibold">{Number(r.planted).toLocaleString('en-GB')}</p></div>
                  <div><p className="text-muted-foreground">Alive</p><p className="text-lg font-semibold text-success">{Number(r.alive).toLocaleString('en-GB')}</p></div>
                  <div><p className="text-muted-foreground">Dead</p><p className="text-lg font-semibold">{Number(r.dead).toLocaleString('en-GB')}</p></div>
                  <div><p className="text-muted-foreground">Could not tell</p><p className="text-lg font-semibold">{Number(r.unresolved).toLocaleString('en-GB')}</p></div>
                  <div><p className="text-muted-foreground">Not yet checked</p><p className="text-lg font-semibold">{Number(r.uninspected).toLocaleString('en-GB')}</p></div>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">{fmtPct(m.confirmedAliveShare)} of those planted are confirmed alive. Of the trees we could classify, {fmtPct(m.survivalAmongClassified)} are alive.</p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
