'use client';

import { useState, useCallback } from 'react';
import { Link as LinkIcon, Check, Share2 } from 'lucide-react';

/** Small button that copies a URL and optionally shows a "Share" action via navigator.share */
export function CopyLink({ url, label }: { url: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async () => {
    try { await navigator.clipboard.writeText(url); }
    catch { /* clipboard failed — ignore */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [url]);

  const share = useCallback(async () => {
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ url }); } catch { /* user cancelled */ }
    } else {
      copy();
    }
  }, [url, copy]);

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={copy}
        className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <LinkIcon className="h-3.5 w-3.5" />}
        {copied ? 'Copied!' : label}
      </button>
      <button
        type="button"
        onClick={share}
        className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition"
        title="Share link"
      >
        <Share2 className="h-3.5 w-3.5" />
        Share
      </button>
    </div>
  );
}
