"use client";
import { useState, useTransition } from 'react';
import { setEmailDigest } from '@/app/actions/notifications';

export function EmailDigestToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="mb-4 rounded-xl border bg-surface p-3 text-sm">
      <label className="flex cursor-pointer items-center gap-3">
        <input type="checkbox" checked={on} disabled={pending} className="h-4 w-4 accent-[var(--color-primary)]"
          onChange={(e) => {
            const next = e.target.checked; setError(false);
            start(async () => { const r = await setEmailDigest(next); if (r.ok) setOn(next); else setError(true); });
          }} />
        <span><span className="font-medium">Email me a short daily summary</span> <span className="text-muted-foreground">of what needs me and what is new.</span></span>
      </label>
      {error && <p role="alert" className="mt-2 text-error">That could not be saved. The email database update (migration 0039) may not have been applied yet.</p>}
    </div>
  );
}
