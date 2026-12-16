import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/notify';
import { buildDigest, type DigestNotice } from '@/lib/digest';

/**
 * Daily summary email. Vercel calls this on a schedule (vercel.json) and sends `Authorization: Bearer $CRON_SECRET`.
 * Needs CRON_SECRET, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY and EMAIL_FROM; without them it does nothing and says why.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  const sb = createAdminClient();
  if (!sb) return NextResponse.json({ skipped: 'SUPABASE_SERVICE_ROLE_KEY is not set' });
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return NextResponse.json({ skipped: 'Email is not configured' });

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  // Everything that still needs a person, plus anything new in the last day.
  const { data: rows, error } = await sb.from('notifications').select('user_id, title, priority, created_at, read_at, actioned_at')
    .or(`and(priority.eq.action,actioned_at.is.null),created_at.gte.${since}`).order('created_at', { ascending: false }).limit(5000);
  if (error) { console.error('digest query failed', error.code); return NextResponse.json({ error: 'Query failed' }, { status: 500 }); }

  const byUser = new Map<string, DigestNotice[]>();
  for (const r of rows ?? []) {
    const isAction = r.priority === 'action' && !r.actioned_at;
    if (!isAction && (r.read_at || r.created_at < since)) continue; // already seen, or old news
    const list = byUser.get(r.user_id) ?? [];
    list.push({ title: String(r.title), priority: isAction ? 'action' : 'info', created_at: String(r.created_at) });
    byUser.set(r.user_id, list);
  }
  if (byUser.size === 0) return NextResponse.json({ sent: 0 });

  const { data: people } = await sb.from('profiles').select('id, full_name, email, status, email_digest').in('id', [...byUser.keys()]);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? '';
  let sent = 0, failed = 0;
  for (const p of people ?? []) {
    if (!p.email || p.status !== 'active' || p.email_digest === false) continue;
    const d = buildDigest(String(p.full_name ?? ''), byUser.get(p.id) ?? [], site);
    if (!d) continue;
    const r = await sendEmail(String(p.email), d.subject, d.text);
    if (r === 'sent') sent++; else if (r === 'failed') failed++;
  }
  return NextResponse.json({ sent, failed });
}
