import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PublicShell } from '@/components/layout/PublicChrome';
import { MriBadge } from '@/components/brand/Logo';
import { brand } from '@/lib/brand';
import { JOURNAL_HERO_BG } from '@/lib/atmosphere';
import { ConfirmForm } from './ConfirmForm';

export const instant = false;

/* ---------- Types matching public_delivery_lookup() JSONB ---------- */

interface DeliveryData {
  delivery_id: string;
  delivery_no: number;
  quantity_dispatched: number;
  dispatched_at: string;
  quantity_received: number | null;
  received_at: string | null;
  difference: number | null;
  difference_note: string | null;
  status: string;
  distribution_reference: string;
  distribution_quantity: number;
  recipient_name: string | null;
  species: string;
  batch_reference: string | null;
  nursery_name: string | null;
}

/* ---------- Helpers ---------- */

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const fmtNum = (n: number) => n.toLocaleString('en-GB');

const kicker = 'text-[11px] font-medium uppercase tracking-[0.18em]';

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y divide-primary-deep/15 border-y border-primary-deep/15">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-6 py-2.5">
          <dt className="text-sm text-muted-foreground">{k}</dt>
          <dd className="text-right font-serif text-lg">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ---------- Page ---------- */

export default async function DeliveryConfirmPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('public_delivery_lookup', { p_token: token });
  if (error || !data) notFound();
  const d = data as DeliveryData;

  const isConfirmed = d.status === 'received';
  const greeting = d.recipient_name ? `Hello ${d.recipient_name.split(' ')[0]}` : 'Hello';

  return (
    <PublicShell mobileBar={false} overlay>
      <main>
        {/* ═══ Cover ═══ */}
        <header className="text-white" style={{ background: JOURNAL_HERO_BG }}>
          <div className="mx-auto max-w-3xl px-4 pb-12 pt-28 sm:px-6 sm:pb-16 sm:pt-32">
            <div className="flex items-center gap-3">
              <MriBadge size={36} className="ring-1 ring-white/20" />
              <p className={`${kicker} text-[#A6DC5A]`}>Delivery confirmation &middot; {brand.name}</p>
            </div>
            <p className="mt-8 font-serif text-xl italic text-white/70">{d.species}</p>
            <h1 className="mt-1 font-serif text-[clamp(2.2rem,8vw,4.5rem)] font-light leading-[0.95] tracking-tight">
              {isConfirmed ? 'Delivery confirmed' : `${greeting},`}
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <StatusBadge value={d.status} />
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium">
                Delivery {d.delivery_no}
              </span>
            </div>
            <p className="mt-6 max-w-2xl font-serif text-lg leading-relaxed text-white/85 sm:text-xl">
              {isConfirmed
                ? `You confirmed receiving ${fmtNum(d.quantity_received!)} seedlings on ${fmtDate(d.received_at!)}.`
                : `We dispatched ${fmtNum(d.quantity_dispatched)} ${d.species} seedlings to you. Please confirm what arrived.`}
            </p>
          </div>
        </header>

        {/* ═══ Content ═══ */}
        <div className="mx-auto max-w-3xl px-4 pb-6 pt-4 sm:px-6">
          {/* What was sent */}
          <section className="border-t border-primary-deep/25 py-8">
            <p className={`${kicker} text-primary`}>What was dispatched</p>
            <div className="mt-4">
              <Facts rows={[
                ['Seedlings sent', fmtNum(d.quantity_dispatched)],
                ['Dispatched', fmtDate(d.dispatched_at)],
                ['Species', d.species],
                ...(d.nursery_name ? [['From nursery', d.nursery_name] as [string, React.ReactNode]] : []),
                ...(d.batch_reference ? [['Batch', d.batch_reference] as [string, React.ReactNode]] : []),
                ['Distribution', d.distribution_reference],
              ]} />
            </div>
          </section>

          {/* Confirmation form or receipt */}
          <section className="border-t border-primary-deep/25 py-8">
            <p className={`${kicker} ${isConfirmed ? 'text-primary' : 'text-primary'}`}>
              {isConfirmed ? 'Your receipt' : 'Confirm what arrived'}
            </p>

            {isConfirmed ? (
              <div className="mt-4">
                <Facts rows={[
                  ['Seedlings received', fmtNum(d.quantity_received!)],
                  ['Confirmed on', fmtDate(d.received_at!)],
                  ...(d.difference !== null && d.difference !== 0
                    ? [['Difference', <span key="diff" className="text-error">{fmtNum(d.difference)} fewer than dispatched</span>] as [string, React.ReactNode]]
                    : []),
                  ...(d.difference_note ? [['Note', d.difference_note] as [string, React.ReactNode]] : []),
                ]} />
                <p className="mt-6 font-serif text-base leading-relaxed text-muted-foreground">
                  Thank you for confirming. This record is now part of the seed-to-tree chain.
                  If something is wrong, contact {brand.name}.
                </p>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border bg-surface p-5 sm:p-8">
                <p className="text-sm text-muted-foreground">
                  Count the seedlings that actually arrived and enter the number below.
                  If fewer arrived than were sent, add a short note explaining why.
                </p>
                <ConfirmForm token={token} dispatched={d.quantity_dispatched} />
              </div>
            )}
          </section>

          {/* Colophon */}
          <footer className="border-t border-primary-deep/25 py-8">
            <p className={`${kicker} text-primary`}>About this record</p>
            <p className="mt-3 max-w-2xl font-serif text-base leading-relaxed text-foreground/80">
              Deliveries are confirmed by the people who receive them. Each confirmation
              feeds back to the seed lot it came from, closing the loop from seed to tree.
              {brand.email && <> Questions? Contact <a href={`mailto:${brand.email}`} className="underline">{brand.email}</a>.</>}
            </p>
          </footer>
        </div>
      </main>
    </PublicShell>
  );
}
