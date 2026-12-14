'use client';

import { useSyncExternalStore } from 'react';

// Reference numbers are hard to memorise, so this device remembers the ones it has submitted.
// Stored only in this browser; the number alone is what the public tracker asks for.
const KEY = 'mri_refs';
const listeners = new Set<() => void>();

function read(): string {
  try { return localStorage.getItem(KEY) ?? '[]'; } catch { return '[]'; }
}

export function saveRef(ref: string) {
  try {
    const list: string[] = JSON.parse(read());
    const next = [ref, ...list.filter((r) => r !== ref)].slice(0, 5);
    localStorage.setItem(KEY, JSON.stringify(next));
    listeners.forEach((l) => l());
  } catch { /* storage blocked: the on-screen and emailed number still work */ }
}

export function useSavedRefs(): string[] {
  const raw = useSyncExternalStore(
    (cb) => { listeners.add(cb); window.addEventListener('storage', cb); return () => { listeners.delete(cb); window.removeEventListener('storage', cb); }; },
    read,
    () => '[]',
  );
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
}
