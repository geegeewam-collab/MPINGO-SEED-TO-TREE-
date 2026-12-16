import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { messagePartner } from '@/app/actions/messages';

export const instant = false;

interface Partner {
  id: string; full_name: string | null; organisation_name: string | null; account_type: string | null; email: string | null; phone: string | null;
  joined_at: string; requests: number; open_requests: number; awaiting_confirmation: number; last_message_at: string | null; unread: number;
}

export default async function PartnersPage() {
  const sb = await createClient();
  const { data: role } = await sb.rpc('current_app_role');
  if (role !== 'admin' && role !== 'coordinator') redirect('/dashboard');
  const { data, error } = await sb.rpc('partner_directory');
  const partners = (data ?? []) as Partner[];

  return (
    <div className="max-w-5xl">
      <PageHeader title="Partners" description="Outside organisations and individuals who have signed up to request seedlings and follow what they received." />
      {error && <p role="alert" className="mb-4 rounded-lg border border-error/30 bg-white p-3 text-sm text-error">The partner list could not be loaded. The partner database update (migration 0039) may not have been applied yet.</p>}
      {partners.length === 0 && !error ? (
        <EmptyState title="No partners yet" body="When an outside partner signs up at /signup they will appear here." />
      ) : (
        <ul className="space-y-3">
          {partners.map((p) => (
            <li key={p.id} className="rounded-xl border bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{p.organisation_name || p.full_name || p.email}</p>
                  <p className="text-sm text-muted-foreground">
                    {[p.organisation_name ? p.full_name : null, p.account_type, p.email, p.phone].filter(Boolean).join(' · ')}
                  </p>
                  <p className="mt-2 text-sm">
                    {p.requests} {p.requests === 1 ? 'request' : 'requests'}
                    {p.open_requests > 0 && <> · <span className="font-medium">{p.open_requests} open</span></>}
                    {p.awaiting_confirmation > 0 && <> · <span className="font-medium text-warning">{p.awaiting_confirmation} delivery {p.awaiting_confirmation === 1 ? 'awaits' : 'deliveries await'} confirmation</span></>}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Joined {new Date(p.joined_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                </div>
                <form action={messagePartner}>
                  <input type="hidden" name="partner" value={p.id} />
                  <button className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-accent">
                    Message{p.unread > 0 ? ` (${p.unread} new)` : ''}
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
