"use client";
import { useActionState } from 'react';
import { recordSowing, recordGermination, recordPotting, reportReady, recordLoss, reviewReport } from '@/app/actions/batches';
import type { FormState } from '@/app/actions/public';
import { inputClass } from '@/components/forms/Field';
import type { Step } from '@/lib/batch-journey';

const idle: FormState = { status: 'idle' };
function Result({ state }: { state: FormState }) {
  if (state.status === 'success') return <p role="status" className="text-sm font-medium text-success">{state.message}</p>;
  if (state.status === 'error') return <p role="alert" className="text-sm text-error">{state.message}</p>;
  return null;
}
const btn = 'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60';

interface StepProps { batch: string; today: string; sown?: number | null; germinated?: number | null; reportable: number; sownOn?: string | null }

function CountDateForm({ batch, action, label, hint, button, defaultCount, today, min }: {
  batch: string; action: (p: FormState, fd: FormData) => Promise<FormState>; label: string; hint: string; button: string; defaultCount?: number | null; today: string; min?: string | null;
}) {
  const [state, run, pending] = useActionState(action, idle);
  return (
    <form action={run} className="space-y-3">
      <input type="hidden" name="batch" value={batch} />
      <p className="text-xs text-muted-foreground">{hint}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium">{label}
          <input name="count" type="number" min={0} step={1} inputMode="numeric" defaultValue={defaultCount ?? undefined} required className={`${inputClass} mt-1 w-40`} />
        </label>
        <label className="text-sm font-medium">Date
          <input name="date" type="date" defaultValue={today} min={min ?? undefined} max={today} required className={`${inputClass} mt-1 w-44`} />
        </label>
        <button type="submit" disabled={pending} className={btn}>{pending ? 'Saving…' : button}</button>
      </div>
      <Result state={state} />
    </form>
  );
}

function ReportForm({ batch, reportable }: { batch: string; reportable: number }) {
  const [state, run, pending] = useActionState(reportReady, idle);
  return (
    <form action={run} className="space-y-3">
      <input type="hidden" name="batch" value={batch} />
      <p className="text-xs text-muted-foreground">How many seedlings are now big enough to leave the nursery. A coordinator checks this before it counts as stock. You can report again as more become ready.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium">Seedlings ready
          <input name="count" type="number" min={1} max={reportable || undefined} step={1} inputMode="numeric" defaultValue={reportable || undefined} required className={`${inputClass} mt-1 w-40`} />
        </label>
        <button type="submit" disabled={pending} className={btn}>{pending ? 'Sending…' : 'Send for review'}</button>
      </div>
      <p className="text-xs text-muted-foreground">{reportable.toLocaleString('en-GB')} could still be reported from this batch.</p>
      <Result state={state} />
    </form>
  );
}

export function NextStepCard({ step, props }: { step: Step; props: StepProps }) {
  const { batch, today, sown, germinated, reportable, sownOn } = props;
  const wrap = (title: string, intro: string | null, body: React.ReactNode) => (
    <section className="space-y-3 rounded-xl border-2 border-primary/30 bg-surface p-5" aria-label="Next step">
      <div><p className="text-xs font-semibold uppercase tracking-wide text-primary">Next step</p><h2 className="text-base font-semibold">{title}</h2>{intro && <p className="mt-1 text-sm text-muted-foreground">{intro}</p>}</div>
      {body}
    </section>
  );
  if (step === 'receive') return wrap('Confirm the seed arrived', 'Use the Confirm receipt button below once the seed is physically at the nursery.', null);
  if (step === 'sow') return wrap('Record sowing', 'Mpingo seed loses viability quickly, so sow soon after it arrives.',
    <CountDateForm batch={batch} action={recordSowing} label="Seeds sown" hint="Count the seeds you put in the beds or trays." button="Record sowing" defaultCount={sown && sown > 0 ? sown : null} today={today} />);
  if (step === 'germination') return wrap('Record germination', 'Wait until the seedlings have come up, usually a few weeks after sowing, then count them.', (
    <div className="space-y-4">
      <CountDateForm batch={batch} action={recordGermination} label="Seeds germinated" hint="Count the seedlings that came up. Enter 0 if none did. You can correct it later." button="Record germination" today={today} min={sownOn} />
      <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Already potted into tubes? Skip ahead</summary>
        <div className="mt-3"><CountDateForm batch={batch} action={recordPotting} label="Seedlings potted" hint="Seedlings moved into planting tubes." button="Record potting" defaultCount={sown} today={today} min={sownOn} /></div></details>
    </div>));
  if (step === 'potting') return wrap('Record potting into tubes', null,
    <CountDateForm batch={batch} action={recordPotting} label="Seedlings potted" hint="How many seedlings you moved into planting tubes." button="Record potting" defaultCount={germinated} today={today} min={sownOn} />);
  if (step === 'report') return wrap('Report seedlings ready', null, <ReportForm batch={batch} reportable={reportable} />);
  if (step === 'review') return <section className="rounded-xl border bg-surface p-5 text-sm text-muted-foreground" aria-label="Next step"><p className="font-semibold text-foreground">Waiting for review</p><p className="mt-1">A coordinator is checking the seedlings you reported. They become stock once approved.</p></section>;
  return null;
}

export function LossForm({ batch, hasStock }: { batch: string; hasStock: boolean }) {
  const [state, run, pending] = useActionState(recordLoss, idle);
  return (
    <form action={run} className="space-y-3 rounded-xl border bg-surface p-5">
      <h2 className="text-sm font-semibold">Record seedlings lost</h2>
      <input type="hidden" name="batch" value={batch} />
      <div className="grid gap-3 sm:grid-cols-3">
        <input name="count" type="number" min={1} step={1} inputMode="numeric" aria-label="Seedlings lost" placeholder="How many" required className={inputClass} />
        {hasStock
          ? <select name="where" aria-label="Where they were lost" defaultValue="beds" className={inputClass}><option value="beds">In the beds (not yet counted as stock)</option><option value="stock">From stock (already counted)</option></select>
          : <input type="hidden" name="where" value="beds" />}
        <input name="note" aria-label="What happened" placeholder="What happened (optional)" className={inputClass} />
      </div>
      <button type="submit" disabled={pending} className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60">{pending ? 'Saving…' : 'Record loss'}</button>
      <Result state={state} />
    </form>
  );
}

export function ReviewCard({ batch, quantity }: { batch: string; quantity: number }) {
  const [state, run, pending] = useActionState(reviewReport, idle);
  return (
    <form action={run} className="space-y-3 rounded-xl border-2 border-warning/40 bg-surface p-5">
      <div><p className="text-xs font-semibold uppercase tracking-wide text-warning">Needs your review</p>
        <h2 className="text-base font-semibold">{quantity.toLocaleString('en-GB')} seedlings reported ready</h2>
        <p className="mt-1 text-sm text-muted-foreground">Approving adds the new seedlings to stock. Return it if the number looks wrong.</p></div>
      <input type="hidden" name="batch" value={batch} />
      <label className="block text-sm text-muted-foreground">Note (needed if you return it)
        <textarea name="note" rows={2} className={`${inputClass} mt-1`} /></label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="decision" value="approve" disabled={pending} className={btn}>Approve</button>
        <button type="submit" name="decision" value="return" disabled={pending} className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60">Return for correction</button>
      </div>
      <Result state={state} />
    </form>
  );
}
