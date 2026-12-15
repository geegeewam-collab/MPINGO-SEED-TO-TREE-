import { createClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmDeliveryForm } from '@/components/modules/DeliveryForms';
import { PortalTitle, PortalEmpty, longDate } from '@/components/modules/PortalBits';

export const instant = false;
type Row = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0).toLocaleString('en-GB');

export default async function PortalDistributions() {
  const sb = await createClient();
  const { data, error } = await sb.rpc('portal_distributions');
  const rows = (data ?? []) as Row[];
  return (
    <>
      <PortalTitle title="Deliveries" sub="Seedlings and seed approved for you, what was sent, and what you confirmed received." />
      {error && <p role="alert" className="rounded-lg border border-error/30 bg-white p-3 text-sm text-error">Your deliveries could not be loaded. The partner portal database update (migration 0036) may not have been applied.</p>}
      {rows.length === 0 && !error ? <PortalEmpty title="Nothing to deliver yet" body="Once a request is approved and the nursery sends it, the delivery appears here and you can confirm what arrived." /> : (
        <ul className="space-y-4">
          {rows.map((d) => {
            const deliveries = (d.deliveries ?? []) as Row[];
            return (
              <li key={String(d.id)} className="rounded-xl border bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><p className="font-mono text-sm font-semibold text-primary">{String(d.reference)}</p>{d.request_reference ? <p className="text-xs text-muted-foreground">From request {String(d.request_reference)}</p> : null}</div>
                  <StatusBadge value={String(d.status)} />
                </div>
                <p className="mt-2 text-sm text-muted-foreground">Approved {n(d.quantity)} {String(d.unit)} · sent {n(d.dispatched)} · confirmed received {n(d.received)}</p>
                {deliveries.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Not sent yet. We will tell you when it is on its way.</p> : (
                  <ul className="mt-3 divide-y rounded-lg border">
                    {deliveries.map((x) => (
                      <li key={String(x.id)} className="p-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-medium">Delivery {String(x.no)}: {n(x.sent)} sent {longDate(String(x.sent_at))}</p><StatusBadge value={String(x.status)} />
                        </div>
                        {x.status === 'received'
                          ? <p className="mt-1 text-muted-foreground">{n(x.received)} arrived {longDate(String(x.received_at))}{Number(x.received) !== Number(x.sent) ? `. ${n(Number(x.sent) - Number(x.received))} fewer than sent.` : ''}</p>
                          : <ConfirmDeliveryForm deliveryId={String(x.id)} distributionId={String(d.id)} dispatched={Number(x.sent)} />}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
