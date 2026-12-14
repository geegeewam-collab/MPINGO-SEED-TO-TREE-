'use client';

import { useEffect } from 'react';
import Link from 'next/link';

// Friendly fallback shown instead of the browser-style "This page couldn't load" screen.
export function ErrorPanel({ error, reset, home = '/dashboard' }: { error: Error & { digest?: string }; reset: () => void; home?: string }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div role="alert" className="mx-auto my-16 max-w-md rounded-2xl border bg-surface p-8 text-center">
      <h1 className="text-xl font-semibold">Something went wrong on this page</h1>
      <p className="mt-2 text-sm text-muted-foreground">Nothing you entered has been lost. Try again, and if it keeps happening tell the network coordinator{error.digest ? ` (reference ${error.digest})` : ''}.</p>
      <div className="mt-5 flex justify-center gap-3">
        <button onClick={reset} className="rounded-lg bg-primary-deep px-4 py-2 text-sm font-medium text-white">Try again</button>
        <Link href={home} className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-accent">Go to dashboard</Link>
      </div>
    </div>
  );
}
