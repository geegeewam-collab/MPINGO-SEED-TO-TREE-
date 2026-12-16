"use client";
import { useState } from 'react';

/** "Share this record": the phone's share sheet where there is one, otherwise copies the link. */
export function ShareRow({ title }: { title: string }) {
  const [msg, setMsg] = useState('');
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url);
      setMsg('Link copied.');
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return; // they closed the share sheet
      setMsg('Copy the address from your browser to share this record.');
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={share} className="rounded-full border border-primary-deep/30 px-4 py-1.5 text-sm font-medium text-primary-deep hover:bg-primary-deep/5">Share this record</button>
      <span role="status" className="text-sm text-muted-foreground">{msg}</span>
    </div>
  );
}
