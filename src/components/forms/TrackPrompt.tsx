'use client';

import Link from 'next/link';
import { useSavedRefs } from '@/lib/saved-refs';

/** Sits at the top of the Join and Request forms so nobody has to submit again just to check progress. */
export function TrackPrompt() {
  const refs = useSavedRefs();
  return (
    <div className="mb-6 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
      <p className="font-medium">Already applied or requested?</p>
      <p className="mt-1 text-muted-foreground">
        {refs.length ? 'Your reference is saved on this device.' : 'Use the reference number we showed you and emailed to you.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {refs.map((r) => (
          <Link key={r} href={`/track?ref=${encodeURIComponent(r)}`} className="rounded-lg bg-primary px-3 py-1.5 font-mono text-xs font-semibold text-primary-foreground">Track {r}</Link>
        ))}
        <Link href="/track" className="rounded-lg border border-primary px-3 py-1.5 text-xs font-semibold text-primary hover:bg-accent">{refs.length ? 'Track another' : 'Track my application'}</Link>
      </div>
    </div>
  );
}
