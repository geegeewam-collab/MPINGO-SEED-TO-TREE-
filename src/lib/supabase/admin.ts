import { createClient } from '@supabase/supabase-js';

// Service-role client for the few public pages that must sign URLs for approved private files.
// Server-only: never import this from a client component. Returns null when the key is not configured,
// so callers degrade (for example, by showing no photos) instead of failing.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
