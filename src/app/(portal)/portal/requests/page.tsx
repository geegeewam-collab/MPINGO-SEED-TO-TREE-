import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PortalTitle, PortalEmpty, btnPrimary, longDate } from '@/components/modules/PortalBits';
import { REQUEST_STATUS_LABEL } from '@/lib/portal';

export const instant = false;
type Row = Record<string, unknown>;

export default async function PortalRequests() {
  const sb = await createClient();
  const { data, error } = await sb.rpc('portal_requests');
  const rows = (data ?? []) as Row[];
  return (
    <>
      <PortalTitle title="My requests" sub="What you have asked for, and where each request stands." actions={<Link href="/portal/requests/new" className={btnPrimary}>New request</Link>} />
      {error && <p role="alert" className="rounded-lg border border-error/30 bg-white p-3 text-sm text-error">Your requests could not be loaded. The partner portal database update (migration 0036) may not have been applied.</p>}
      {rows.length === 0 && !error ? <PortalEmpty title="No requests yet" body="Ask for seed or seedlings and follow it here from review to delivery." action={<Link href="/portal/requests/new" className={btnPrimary}>Make a request</Link>} /> : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const asked = Number(r.requested_quantity), approved = r.approved_quantity == null ? null : Number(r.approved_quantity);
            return (
              <li key={String(r.id)} className="rounded-xl border bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-sm font-semibold text-primary">{String(r.reference)}</p>
                  <span title={REQUEST_STATUS_LABEL[String(r.status)]}><StatusBadge value={String(r.status)} /></span>
                </div>
                <p className="mt-2 text-sm"><span className="font-medium">{asked.toLocaleString('en-GB')} {String(r.unit)}</span> of {String(r.request_type)} for {String(r.county)}</p>
                <p className="mt-1 text-sm text-muted-foreground">{String(r.intended_use)}</p>
                {r.status === 'approved' && approved !== null && approved < asked && <p className="mt-2 rounded-lg bg-gold/10 p-2 text-sm">Approved for {approved.toLocaleString('en-GB')} of the {asked.toLocaleString('en-GB')} you asked for.</p>}
                {r.review_notes != null && String(r.review_notes) !== '' && <p className="mt-2 rounded-lg bg-muted p-2 text-sm">{String(r.review_notes)}</p>}
                <p className="mt-2 text-xs text-muted-foreground">Sent {longDate(String(r.created_at))}{r.reviewed_at ? ` · updated ${longDate(String(r.reviewed_at))}` : ''}</p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
