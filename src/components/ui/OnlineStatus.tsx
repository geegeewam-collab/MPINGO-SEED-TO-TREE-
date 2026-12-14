"use client";
import { useSyncExternalStore } from 'react';

function subscribe(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}

/** Small connection indicator — reflects the browser's real online state. */
export function OnlineStatus({ tone = 'default' }: { tone?: 'default' | 'light' }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  return (
    <span className={`inline-flex items-center gap-2 text-xs ${tone === 'light' ? 'text-white/85 drop-shadow' : 'text-muted-foreground'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${online ? 'bg-success' : 'bg-gold'}`} aria-hidden="true" />
      {online ? 'Online' : 'Offline — changes will sync later'}
    </span>
  );
}
