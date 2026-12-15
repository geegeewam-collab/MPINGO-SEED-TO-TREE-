"use client";
import { useSearchParams } from 'next/navigation';

/** Shown on the sign-in page when Google sign-in could not start (for example it is not switched on yet). */
export function GoogleNotice() {
  const unavailable = useSearchParams().get('google') === 'unavailable';
  if (!unavailable) return null;
  return <p role="alert" className="mb-4 rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">Google sign-in is not available right now. Please use your email address and password.</p>;
}
