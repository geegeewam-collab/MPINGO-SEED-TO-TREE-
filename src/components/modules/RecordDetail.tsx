import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { headers } from 'next/headers';
import QRCode from 'qrcode';
import { createClient } from '@/lib/supabase/server';
import { getModule, recordCreator, RELATIONS, PHOTO_ENTITY_TYPE } from '@/lib/modules';
import { calculateSurvivalMetrics } from '@/lib/calculations/survival';
import { fmtPct } from '@/lib/queries';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { relationLabel } from './NewRecordPage';
import { TransitionPanel, GroveUpdateForm, UpdateToggle } from './ActionPanels';
import { BatchJourney } from './BatchJourney';
import { NextStepCard, LossForm, ReviewCard } from './BatchSteps';
import { nextStep, reportable, germinationRate } from '@/lib/batch-journey';
import { loadAssignments } from '@/lib/assignments';
import { listAssignable } from '@/app/actions/assignments';
import { AssignForm, AssignmentRows } from './AssignPanel';
import { ThreadView } from './ThreadView';
import { loadMessages } from '@/lib/messages';
import { PhotoUploader, PublicToggle, RemovePhoto } from './Photos';
import { DispatchForm, ConfirmDeliveryForm } from './DeliveryForms';
import { CopyLink } from './CopyLink';

type Row = Record<string, unknown>;
const EXTRA: Record<string, [string, string][]> = {
  requests: [['requester_name', 'Requester'], ['email', 'Email'], ['phone', 'Phone'], ['organisation_name', 'Organisation'], ['request_type', 'Request'], ['requested_quantity', 'Quantity'], ['unit', 'Unit'], ['intended_use', 'Intended use'], ['county', 'County'], ['destination_details', 'Destination'], ['desired_date', 'Wanted by'], ['review_notes', 'Review notes']],
  members: [['full_name', 'Name'], ['applicant_type', 'Type'], ['organisation_name', 'Organisation'], ['email', 'Email'], ['phone', 'Phone'], ['county', 'County'], ['location_details', 'Location'], ['experience_notes', 'Experience'], ['participation_goal', 'Hopes'], ['review_notes', 'Review notes']],
  survival: [['verification_notes', 'Reviewer note'], ['verification_date', 'Reviewed on']],
  distributions: [['dispatch_date', 'Dispatched'], ['receipt_date', 'Received']],
  batches: [['allocation_date', 'Allocated'], ['loss_count', 'Seedlings lost'], ['seedlings_produced', 'Reported ready'], ['current_stock', 'In stock now'], ['production_review_notes', 'Review note']],
};
const fmt = (v: unknown): React.ReactNode => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (Array.isArray(v)) return v.length ? v.join(', ') : '—';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return String(v);
};

export async function RecordDetail({ slug, id, saved }: { slug: string; id: string; saved?: boolean }) {
  const def = getModule(slug);
  if (!def) notFound();
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/login');
  const { data: roleData } = await sb.rpc('current_app_role');
  const role = String(roleData ?? '');
  const { data, error } = await sb.from(def.table).select('*').eq('id', id).maybeSingle();
  if (error || !data) notFound();
  const row = data as Row;

  const rows: [string, React.ReactNode][] = [];
  for (const f of def.fields) {
    let v: React.ReactNode = fmt(row[f.name]);
    if (f.type === 'relation' && row[f.name] && RELATIONS[f.relation ?? '']?.person) {
      const { data: ppl } = await sb.rpc('person_options', { p_role: RELATIONS[f.relation ?? ''].person });
      v = ((ppl ?? []) as { id: string; full_name: string }[]).find((x) => x.id === row[f.name])?.full_name ?? 'Assigned';
    } else if (f.type === 'relation' && row[f.name]) {
      const rel = RELATIONS[f.relation ?? ''];
      const { data: rr } = await sb.from(rel.table).select(rel.select).eq('id', String(row[f.name])).maybeSingle();
      v = rr ? relationLabel(f.relation ?? '', rr as unknown as Row) : 'Not visible to you';
    }
    rows.push([f.label, v]);
  }
  for (const [k, label] of EXTRA[slug] ?? []) rows.push([label, fmt(row[k])]);
  rows.push(['Recorded', fmt(row.created_at)]);

  const status = slug === 'groves' ? (row.is_published ? 'published' : 'draft') : def.statusColumn ? String(row[def.statusColumn]) : null;
  const title = String(row.title ?? row.reference ?? row.full_name ?? def.singular);
  const isCreator = recordCreator(row) === user.id;
  const editable = def.createRoles.length > 0 && (def.editRoles ?? def.createRoles).includes(role)
    && (!def.editWhen || !status || def.editWhen.includes(status))
    && !(slug === 'survival' && role === 'coordinator' && row.observer_id !== user.id);
  const eligible = (def.transitions ?? []).filter((t) => status !== null && t.from.includes(status) && t.roles.includes(role));
  // Separation of duties: the creator does not see approve/verify buttons, unless nobody else could make the decision.
  const blocked = isCreator ? eligible.filter((t) => t.notSelf) : [];
  let soleApprover = false;
  if (blocked.length > 0) {
    const { data: other } = await sb.rpc('has_other_approver', { p_roles: Array.from(new Set(blocked.flatMap((t) => t.roles))) });
    soleApprover = other !== true; // if the check cannot run, never lock the creator out
  }
  const available = eligible.filter((t) => soleApprover || !(t.notSelf && isCreator));

  // Assignments on this record: everyone who can see them sees them; admin and coordinator can hand out more work.
  const today = new Date().toISOString().slice(0, 10);
  const canAssign = role === 'admin' || role === 'coordinator';
  const recordAssignments = await loadAssignments(sb, { id: user.id, role }, today, { module: slug, recordId: id, openOnly: true });
  const assignable = canAssign ? await listAssignable() : [];
  const targetStatuses = Array.from(new Map((def.transitions ?? []).map((t) => [t.to, { to: t.to, label: t.label }])).values());

  // The comment thread on this record (created on the first message). Staff who can see the record can read and write it.
  let threadId: string | null = null; let threadMessages: Awaited<ReturnType<typeof loadMessages>> = []; let threadOn = true;
  {
    const { data: th, error: the } = await sb.from('threads').select('id').eq('kind', 'record').eq('module', slug).eq('record_id', id).maybeSingle();
    if (the) threadOn = false; // the messaging update has not been applied yet: hide the section instead of showing errors
    else if (th) { threadId = String(th.id); threadMessages = await loadMessages(sb, threadId, user.id); await sb.rpc('mark_thread_read', { p_thread: threadId }); }
  }

  // A request made from a partner account: staff can talk to that partner from here (the same shared conversation as in the Inbox).
  let partnerThread: { id: string | null; messages: Awaited<ReturnType<typeof loadMessages>> } | null = null;
  const partnerId = slug === 'requests' && typeof row.requester_id === 'string' && ['admin', 'coordinator'].includes(role) ? row.requester_id : null;
  if (partnerId) {
    const { data: pt } = await sb.from('threads').select('id').eq('kind', 'portal').eq('partner_id', partnerId).maybeSingle();
    partnerThread = { id: pt ? String(pt.id) : null, messages: pt ? await loadMessages(sb, String(pt.id), user.id) : [] };
    if (pt) await sb.rpc('mark_thread_read', { p_thread: String(pt.id) });
  }

  // Section data
  let qr: { svg: string; url: string } | null = null;
  let sourcesList: Row[] = [], batchList: Row[] = [], moves: Row[] = [], groveUpdates: Row[] = [];
  let metrics: ReturnType<typeof calculateSurvivalMetrics> | null = null, planted: number | null = null;
  let photos: { id: string; path: string; url: string; mine: boolean; isPublic: boolean }[] = [];
  if (slug === 'seed-lots') {
    const { data: s } = await sb.from('seed_lot_sources').select('mother_trees(id, reference, county)').eq('seed_lot_id', id);
    sourcesList = ((s ?? []) as unknown as { mother_trees: Row | Row[] | null }[]).flatMap((x) => (Array.isArray(x.mother_trees) ? x.mother_trees : x.mother_trees ? [x.mother_trees] : []));
    const { data: b } = await sb.from('nursery_batches').select('id, reference, current_stock').eq('seed_lot_id', id);
    batchList = (b ?? []) as unknown as Row[];
    const h = await headers();
    const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
    const url = `${origin}/trace/${String(row.public_token)}`;
    qr = { svg: await QRCode.toString(url, { type: 'svg', margin: 1, width: 192 }), url };
  }
  const photoEntityType = PHOTO_ENTITY_TYPE[slug];
  if (def.photos && photoEntityType) {
    const { data: ph } = await sb.from('evidence_photos').select('id, storage_path, uploaded_by, is_public').eq('entity_type', photoEntityType).eq('entity_id', id).order('created_at');
    const list = (ph ?? []) as unknown as { id: string; storage_path: string; uploaded_by: string; is_public: boolean }[];
    const { data: signed } = list.length ? await sb.storage.from('evidence').createSignedUrls(list.map((x) => x.storage_path), 3600) : { data: [] };
    photos = list.flatMap((x) => { const u = (signed ?? []).find((y) => y.path === x.storage_path)?.signedUrl; return u ? [{ id: x.id, path: x.storage_path, url: u, mine: x.uploaded_by === user.id || role === 'admin', isPublic: x.is_public }] : []; });
  }
  if (slug === 'groves') {
    const { data: gu } = await sb.from('grove_updates').select('id, update_date, title, content, is_public').eq('grove_id', id).order('update_date', { ascending: false });
    groveUpdates = (gu ?? []) as unknown as Row[];
  }
  if (slug === 'batches') {
    const { data: m } = await sb.from('nursery_inventory_movements').select('movement_type, quantity, movement_date, notes').eq('batch_id', id).order('movement_date', { ascending: false }).limit(50);
    moves = (m ?? []) as unknown as Row[];
  }
  let deliveries: Row[] = []; let deliveriesOk = true; let confirmOrigin = '';
  if (slug === 'distributions') {
    const h2 = await headers();
    confirmOrigin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h2.get('x-forwarded-proto') ?? 'https'}://${h2.get('x-forwarded-host') ?? h2.get('host')}`;
    const { data: dl, error: dle } = await sb.from('distribution_deliveries').select('id, delivery_no, quantity_dispatched, dispatched_at, quantity_received, received_at, difference, difference_note, status, confirm_token').eq('distribution_id', id).order('delivery_no');
    deliveriesOk = !dle; deliveries = (dl ?? []) as unknown as Row[];
  }
  if (slug === 'survival') {
    const { data: ev } = await sb.from('planting_events').select('quantity_planted').eq('id', String(row.planting_event_id)).maybeSingle();
    planted = ev ? Number((ev as Row).quantity_planted) : null;
    if (planted !== null) metrics = calculateSurvivalMetrics(planted, Number(row.confirmed_alive), Number(row.confirmed_dead), Number(row.unresolved), Number(row.uninspected));
  }

  return (
    <div className="max-w-4xl space-y-6">
      <Link href={def.basePath} className="text-sm text-muted-foreground hover:text-foreground">Back to {def.title}</Link>
      <PageHeader title={title} description={status ? undefined : undefined} actions={<div className="flex items-center gap-3">{status && <StatusBadge value={status} />}{editable && <Link href={`${def.basePath}/${id}/edit`} className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-accent">Edit</Link>}</div>} />
      {saved && <p role="status" className="rounded-lg border border-success/30 bg-success/10 p-3 text-sm font-medium text-success">Saved.</p>}

      <dl className="divide-y rounded-xl border bg-surface">
        {rows.map(([k, v]) => <div key={k} className="grid gap-1 px-5 py-3 text-sm sm:grid-cols-3"><dt className="text-muted-foreground">{k}</dt><dd className="sm:col-span-2 whitespace-pre-line">{v}</dd></div>)}
      </dl>

      {def.coords && row.latitude !== null && row.latitude !== undefined && (
        <div className="rounded-xl border bg-surface p-5 text-sm">
          <p className="font-medium">Private location</p>
          <p className="mt-1 text-muted-foreground">Visible to authorised staff only. Never shown on public pages.</p>
          <p className="mt-2">{String(row.latitude)}, {String(row.longitude)} {row.location_accuracy ? `(accuracy about ${String(row.location_accuracy)} m)` : ''}, entered {row.capture_method === 'gps' ? 'from GPS' : 'by hand'}</p>
        </div>
      )}

      {metrics && planted !== null && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[['Alive among trees classified', metrics.survivalAmongClassified, 'Alive divided by alive plus dead.'], ['Confirmed alive of those planted', metrics.confirmedAliveShare, `Alive divided by ${planted} planted.`], ['Trees assessed', metrics.assessmentCoverage, 'Alive, dead and unresolved divided by planted.']].map(([l, v, n]) => (
            <div key={String(l)} className="rounded-xl border bg-surface p-4"><p className="text-sm text-muted-foreground">{String(l)}</p><p className="mt-1 text-2xl font-semibold">{fmtPct(v as number | null)}</p><p className="mt-1 text-xs text-muted-foreground">{String(n)}</p></div>
          ))}
        </div>
      )}

      {qr && (
        <div className="flex flex-col gap-5 rounded-xl border bg-surface p-5 sm:flex-row sm:items-center">
          <div className="h-40 w-40 shrink-0 rounded-lg border bg-white p-2 [&_svg]:h-full [&_svg]:w-full" role="img" aria-label="QR code for the public record" dangerouslySetInnerHTML={{ __html: qr.svg }} />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium">Public record QR code</p>
            <p className="mt-1 text-xs text-muted-foreground">Anyone with this link sees the approved public summary only.</p>
            <p className="mt-3 break-all rounded-lg bg-muted/50 px-3 py-2 font-mono text-xs">{qr.url}</p>
            <a href={qr.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-accent">Open public page</a>
          </div>
        </div>
      )}
      {slug === 'seed-lots' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border bg-surface p-5 text-sm"><p className="font-medium">Source mother trees</p>{sourcesList.length ? <ul className="mt-2 space-y-1">{sourcesList.map((m) => <li key={String(m.id)}><Link className="underline" href={`/provenance/mother-trees/${String(m.id)}`}>{String(m.reference)}</Link> <span className="text-muted-foreground">{String(m.county ?? '')}</span></li>)}</ul> : <p className="mt-2 text-muted-foreground">None visible.</p>}</div>
          <div className="rounded-xl border bg-surface p-5 text-sm"><p className="font-medium">Nursery batches</p>{batchList.length ? <ul className="mt-2 space-y-1">{batchList.map((b) => <li key={String(b.id)}><Link className="underline" href={`/production/batches/${String(b.id)}`}>{String(b.reference)}</Link> <span className="text-muted-foreground">{String(b.current_stock)} in stock</span></li>)}</ul> : <p className="mt-2 text-muted-foreground">No batches sown from this lot yet.</p>}</div>
        </div>
      )}
      {slug === 'batches' && (
        <>
          {(() => {
            const canWork = ['admin', 'coordinator', 'nursery_operator'].includes(role);
            const step = nextStep(row);
            const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' });
            const rate = germinationRate(row.germination_count, row.seeds_sown);
            return (
              <>
                {rate !== null && <p className="rounded-xl border bg-surface p-4 text-sm"><span className="font-medium">Germination rate {rate}%</span> <span className="text-muted-foreground">({Number(row.germination_count).toLocaleString('en-GB')} of {Number(row.seeds_sown).toLocaleString('en-GB')} seeds). This feeds back to the seed lot and its mother trees.</span></p>}
                <BatchJourney row={row} />
                {canWork && step !== 'done' && <NextStepCard step={step} props={{ batch: id, today, sown: Number(row.seeds_sown) || null, germinated: row.germination_count == null ? null : Number(row.germination_count), reportable: reportable(row), sownOn: row.sown_on ? String(row.sown_on) : null }} />}
                {row.production_status === 'returned' && <p role="status" className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm"><span className="font-medium">Returned for correction.</span> {fmt(row.production_review_notes)}</p>}
                {['admin', 'coordinator'].includes(role) && row.production_status === 'submitted' && <ReviewCard batch={id} quantity={Math.max(Number(row.seedlings_produced) - Number(row.produced_approved ?? 0), 0)} />}
                {canWork && ['germinating', 'growing', 'ready', 'active'].includes(status ?? '') && <LossForm batch={id} hasStock={Number(row.current_stock) > 0} />}
              </>
            );
          })()}
          <div className="rounded-xl border bg-surface p-5 text-sm"><p className="font-medium">Stock history</p>
            {moves.length === 0 ? <p className="mt-2 text-muted-foreground">No stock movements recorded.</p> : (
              <table className="mt-3 w-full"><thead className="text-left text-muted-foreground"><tr><th className="py-1 font-medium">Date</th><th className="font-medium">Type</th><th className="font-medium">Quantity</th><th className="font-medium">Notes</th></tr></thead>
                <tbody className="divide-y">{moves.map((m, i) => <tr key={i}><td className="py-2">{fmt(m.movement_date)}</td><td><StatusBadge value={String(m.movement_type)} /></td><td>{String(m.quantity)}</td><td className="text-muted-foreground">{fmt(m.notes)}</td></tr>)}</tbody></table>)}
          </div>
        </>
      )}

      {slug === 'distributions' && deliveriesOk && (() => {
        const approved = Number(row.quantity) || 0;
        const sent = deliveries.reduce((t, d) => t + Number(d.quantity_dispatched), 0);
        const got = deliveries.reduce((t, d) => t + (d.quantity_received == null ? 0 : Number(d.quantity_received)), 0);
        const short = deliveries.reduce((t, d) => t + (d.difference == null ? 0 : Number(d.difference)), 0);
        const canConfirm = ['admin', 'coordinator'].includes(role) || row.recipient_id === user.id;
        const canDispatch = ['admin', 'coordinator', 'nursery_operator'].includes(role) && ['approved', 'dispatched'].includes(String(row.status)) && approved - sent > 0;
        const n = (v: number) => v.toLocaleString('en-GB');
        return (
          <div className="space-y-4 rounded-xl border bg-surface p-5 text-sm">
            <div>
              <p className="font-medium">Deliveries</p>
              <p className="mt-1 text-muted-foreground">Approved {n(approved)} &middot; dispatched {n(sent)} &middot; confirmed received {n(got)}{short !== 0 ? <> &middot; <span className="font-medium text-error">{n(short)} fewer arrived than were sent</span></> : null}</p>
            </div>
            {deliveries.length === 0 ? <p className="text-muted-foreground">Nothing has been dispatched yet.</p> : (
              <ul className="divide-y">
                {deliveries.map((d) => (
                  <li key={String(d.id)} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">Delivery {String(d.delivery_no)}: {n(Number(d.quantity_dispatched))} seedlings sent {fmt(d.dispatched_at)}</p>
                      <StatusBadge value={String(d.status)} />
                    </div>
                    {d.status === 'received' ? (
                      <p className="mt-1 text-muted-foreground">{n(Number(d.quantity_received))} arrived {fmt(d.received_at)}{Number(d.difference) !== 0 ? `, difference ${n(Number(d.difference))}` : ''}{d.difference_note ? `. ${String(d.difference_note)}` : ''}</p>
                    ) : canConfirm ? <ConfirmDeliveryForm deliveryId={String(d.id)} distributionId={id} dispatched={Number(d.quantity_dispatched)} />
                      : <p className="mt-1 text-muted-foreground">Waiting for the recipient to confirm what arrived.</p>}
                    {d.confirm_token != null && d.status !== 'received' && (
                      <CopyLink url={`${confirmOrigin}/deliveries/confirm/${String(d.confirm_token)}`} label="Confirmation link" />
                    )}
                  </li>
                ))}
              </ul>
            )}
            {canDispatch && <DispatchForm distributionId={id} remaining={approved - sent} />}
          </div>
        );
      })()}

      {def.photos && photoEntityType && (
        <div className="space-y-3 rounded-xl border bg-surface p-5 text-sm">
          <div className="flex items-center gap-2">
            <p className="font-medium">Photo evidence</p>
            {def.photos === 'required' && photos.length === 0 && (
              <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">Photos needed</span>
            )}
          </div>
          {photos.length === 0 ? <p className="text-muted-foreground">{def.photos === 'required' ? 'No photos yet — please add at least one.' : 'No photos yet.'}</p> : (
            <ul className="grid gap-3 sm:grid-cols-3">{photos.map((p) => (
              <li key={p.id} className="space-y-1.5">
                <a href={p.url} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="Field evidence" className="aspect-[4/3] w-full rounded-lg border object-cover" />
                </a>
                {['admin', 'coordinator'].includes(role) && <PublicToggle id={p.id} isPublic={p.isPublic} />}
                {p.mine && !(slug === 'survival' && status === 'verified') && <RemovePhoto kind="evidence" id={p.id} path={p.path} />}
              </li>))}</ul>)}
          {['admin', 'coordinator'].includes(role) && photos.length > 0 && (
            <p className="text-xs text-muted-foreground">Photos are private unless you tick &ldquo;Show on public page&rdquo;. Only publish photos you are happy for anyone to see: no faces of people who have not agreed, nothing that shows an exact location.</p>
          )}
          {!(slug === 'survival' && status === 'verified') && !['pending', 'sponsor'].includes(role)
            ? <PhotoUploader kind={photoEntityType as Parameters<typeof PhotoUploader>[0]['kind']} recordId={id} />
            : slug === 'survival' && <p className="text-xs text-muted-foreground">Photos cannot be added once a check has been verified.</p>}
        </div>
      )}
      {slug === 'groves' && (
        <>
          <div className="space-y-3 rounded-xl border bg-surface p-5 text-sm">
            <p className="font-medium">Approved photos for the public page</p>
            {((row.approved_photos as string[] | null) ?? []).length === 0 ? <p className="text-muted-foreground">No photos yet.</p> : (
              <ul className="grid gap-3 sm:grid-cols-3">{((row.approved_photos as string[] | null) ?? []).map((u) => (
                <li key={u} className="space-y-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="Grove photograph" className="aspect-[4/3] w-full rounded-lg border object-cover" />
                  <RemovePhoto kind="grove" path={u} recordId={id} />
                </li>))}</ul>)}
            <p className="text-xs text-muted-foreground">Only add photos you are happy for anyone to see. Do not include faces of people who have not agreed, or anything that shows an exact location.</p>
            <PhotoUploader kind="grove" recordId={id} />
          </div>
          <GroveUpdateForm grove={id} />
          <div className="rounded-xl border bg-surface p-5 text-sm"><p className="font-medium">Updates</p>
            {groveUpdates.length === 0 ? <p className="mt-2 text-muted-foreground">No updates yet.</p> : (
              <ol className="mt-3 divide-y">{groveUpdates.map((u) => (
                <li key={String(u.id)} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div><p className="text-xs text-muted-foreground">{fmt(u.update_date)} · {u.is_public ? 'Public' : 'Private'}</p><p className="font-medium">{String(u.title)}</p><p className="text-muted-foreground">{String(u.content)}</p></div>
                  <UpdateToggle grove={id} update={String(u.id)} isPublic={Boolean(u.is_public)} />
                </li>))}</ol>)}
          </div>
        </>
      )}
      {(recordAssignments.length > 0 || canAssign) && (
        <section className="space-y-3 rounded-xl border bg-surface p-5" aria-label="Assignments">
          <h2 className="text-sm font-semibold">Assignments</h2>
          {recordAssignments.length > 0 ? <AssignmentRows items={recordAssignments} /> : <p className="text-sm text-muted-foreground">Nothing is assigned on this record.</p>}
          {canAssign && (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium text-primary">Assign this to someone</summary>
              <div className="mt-3"><AssignForm slug={slug} recordId={id} people={assignable} statuses={targetStatuses} /></div>
            </details>
          )}
        </section>
      )}
      {partnerId && partnerThread && (
        <section className="space-y-3 rounded-xl border bg-surface p-5" aria-label="Partner conversation">
          <h2 className="text-sm font-semibold">Conversation with the requester</h2>
          <p className="text-xs text-muted-foreground">This person has a partner account. They see your replies as coming from the MRI team, and every admin and coordinator shares this conversation.</p>
          <ThreadView threadId={partnerThread.id} target={{ kind: 'portal', partnerId }} initial={partnerThread.messages} empty="No messages with this partner yet." compact />
        </section>
      )}
      {threadOn && ['admin', 'coordinator', 'verifier', 'nursery_operator'].includes(role) && (
        <section className="space-y-3 rounded-xl border bg-surface p-5" aria-label="Thread">
          <h2 className="text-sm font-semibold">Thread</h2>
          <p className="text-xs text-muted-foreground">Talk about this record with the people who can see it. Questions, corrections and decisions stay with the record.</p>
          <ThreadView threadId={threadId} target={{ kind: 'record', module: slug, recordId: id }} initial={threadMessages} empty="No comments yet." compact />
        </section>
      )}
      {blocked.length > 0 && !soleApprover && (
        <p className="rounded-lg border bg-surface p-4 text-sm text-muted-foreground">You created this record. Someone else will review and approve it.</p>
      )}
      {available.length > 0 && <TransitionPanel slug={slug} id={id} actions={available.map((t) => ({ to: t.to, label: t.label, danger: t.danger }))} askNotes={available.some((t) => t.needsNotes) || !!def.notesColumn} requestedQuantity={slug === 'requests' ? Number(row.requested_quantity) || undefined : undefined} />}
    </div>
  );
}
