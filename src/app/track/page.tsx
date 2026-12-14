'use client';

import { useEffect, useState, useTransition } from 'react';
import { PublicShell, PublicHero } from '@/components/layout/PublicChrome';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Search } from 'lucide-react';
import { inputClass } from '@/components/forms/Field';
import { trackReference } from '@/app/actions/public';
import { useSavedRefs } from '@/lib/saved-refs';

type Step = { label: string; date?: string; active: boolean; done: boolean };

function Timeline({ steps }: { steps: Step[] }) {
  return (
    <ol className="relative ml-3 border-l-2 border-muted">
      {steps.map((s, i) => (
        <li key={i} className="relative mb-6 ml-6 last:mb-0">
          <span className={`absolute -left-[1.9rem] flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-background ${
            s.done ? 'bg-success' : s.active ? 'bg-primary' : 'bg-muted'
          }`} />
          <div className="flex flex-col">
            <span className={`text-sm font-medium ${s.done || s.active ? 'text-foreground' : 'text-muted-foreground'}`}>{s.label}</span>
            {s.date && <span className="text-xs text-muted-foreground">{s.date}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

type TrackResult = {
  found: boolean;
  kind?: 'request' | 'application';
  reference?: string;
  name?: string;
  type?: string;
  status?: string;
  submitted_at?: string;
  reviewed_at?: string;
  review_notes?: string;
};

function formatDate(iso?: string): string | undefined {
  if (!iso) return undefined;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function buildSteps(status: string, submitted_at?: string, reviewed_at?: string): Step[] {
  const submitted = formatDate(submitted_at);
  const reviewed = formatDate(reviewed_at);
  const s = status.toLowerCase();

  const steps: Step[] = [
    { label: 'Submitted', date: submitted, active: s === 'submitted' || s === 'pending', done: true },
  ];

  if (s === 'under_review') {
    steps.push({ label: 'Under review', date: reviewed, active: true, done: false });
    steps.push({ label: 'Decision', active: false, done: false });
  } else if (s === 'approved' || s === 'fulfilled') {
    steps.push({ label: 'Reviewed', date: reviewed, active: false, done: true });
    steps.push({ label: s === 'fulfilled' ? 'Fulfilled' : 'Approved', date: s === 'fulfilled' ? reviewed : undefined, active: s === 'approved', done: s === 'fulfilled' });
  } else if (s === 'rejected') {
    steps.push({ label: 'Reviewed', date: reviewed, active: false, done: true });
    steps.push({ label: 'Not approved', date: reviewed, active: true, done: false });
  } else if (s === 'cancelled') {
    steps.push({ label: 'Cancelled', date: reviewed, active: true, done: false });
  } else {
    // pending or unknown
    steps.push({ label: 'Under review', active: false, done: false });
    steps.push({ label: 'Decision', active: false, done: false });
  }

  return steps;
}

export default function TrackPage() {
  const [ref, setRef] = useState('');
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  const saved = useSavedRefs();

  const lookup = (value: string) => {
    const trimmed = value.trim().toUpperCase();
    if (!trimmed) { setError('Enter a reference number'); return; }
    setRef(trimmed);
    setError('');
    startTransition(async () => {
      const r = await trackReference(trimmed);
      setResult(r);
      if (!r.found) setError('No request or application found with that reference number. Check the number and try again.');
    });
  };

  const handleSubmit = (e: React.FormEvent) => { e.preventDefault(); lookup(ref); };

  // A link from the email or the join page (/track?ref=APP-000001) opens straight to the result.
  useEffect(() => {
    const fromLink = new URLSearchParams(window.location.search).get('ref');
    if (!fromLink) return;
    const id = setTimeout(() => lookup(fromLink), 0);
    return () => clearTimeout(id);
  }, []);

  return (
    <PublicShell mobileBar={false} overlay>
      <PublicHero title="Track your request" intro="Enter the reference number you received when you submitted your request or application." width="max-w-xl" />
      <main className="mx-auto max-w-xl px-4 py-10 sm:py-12">
        <form onSubmit={handleSubmit} className="flex gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={ref}
              onChange={(e) => setRef(e.target.value.toUpperCase())}
              placeholder="REQ-000001 or APP-000001"
              className={`${inputClass} pl-9`}
              autoComplete="off"
              autoCapitalize="characters"
            />
          </div>
          <button type="submit" disabled={pending} className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {pending ? 'Checking…' : 'Check'}
          </button>
        </form>

        {saved.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Saved on this device:</span>
            {saved.map((r) => (
              <button key={r} type="button" onClick={() => lookup(r)} className="rounded-lg border border-primary px-3 py-1 font-mono text-xs font-semibold text-primary hover:bg-accent">{r}</button>
            ))}
          </div>
        )}

        {error && <p role="alert" className="mt-4 rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">{error}</p>}

        {result?.found && (
          <div className="mt-8 rounded-2xl border bg-surface p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {result.kind === 'request' ? 'Seed request' : 'Membership application'}
                </p>
                <h2 className="mt-0.5 text-lg font-semibold">{result.reference}</h2>
                {result.name && <p className="mt-0.5 text-sm text-muted-foreground">{result.name}</p>}
              </div>
              {result.status && <StatusBadge value={result.status} />}
            </div>

            <div className="mt-6">
              <Timeline steps={buildSteps(result.status ?? 'pending', result.submitted_at, result.reviewed_at)} />
            </div>

            {result.review_notes && (
              <div className="mt-5 rounded-lg border bg-muted/30 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Reviewer notes</p>
                <p className="mt-1 text-sm">{result.review_notes}</p>
              </div>
            )}

            {result.status === 'approved' && result.kind === 'request' && (
              <p className="mt-4 text-sm text-success">Your request has been approved. A coordinator will contact you about collection or delivery.</p>
            )}
          </div>
        )}

        <p className="mt-6 text-xs text-muted-foreground">
          Reference numbers start with REQ- for seed requests or APP- for membership applications.
          If you have lost your reference number, check your email for our confirmation or contact us. Tracking by phone number is coming soon.
        </p>
      </main>
    </PublicShell>
  );
}
