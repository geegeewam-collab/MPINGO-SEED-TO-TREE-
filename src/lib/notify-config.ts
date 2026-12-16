/**
 * Notification event definitions.
 *
 * Every meaningful state change in the system produces a notification event.
 * Phase 1: all events route to admin users. Phase 2: role-based routing with
 * admin-configurable checkboxes.
 */

export type NotifyPriority = 'action' | 'info';

export interface NotifyEvent {
  /** Machine-readable event type, e.g. 'distribution.approved' */
  type: string;
  /** Human-readable title shown in the notification list */
  title: string;
  /** Short body text with context */
  body: string;
  /** Which module this belongs to */
  module: string;
  /** The record's UUID */
  recordId: string;
  /** The record's human reference, e.g. "DIS-0012" */
  recordRef: string;
  /** UUID of the person who performed the action */
  actorId: string;
  /** Whether this needs the recipient to do something */
  priority: NotifyPriority;
}

/**
 * Which roles should receive notifications for each event type.
 * Phase 1: everything goes to admin. This map is here so Phase 2 can
 * switch to database-driven routing without changing the event producers.
 */
export const ROUTE: Record<string, string[]> = {
  // --- Provenance ---
  'mother-tree.created':          ['admin', 'coordinator'],
  'mother-tree.verified':         ['admin', 'coordinator'],

  // --- Seed ---
  'seed-collection.created':      ['admin', 'coordinator'],
  'seed-lot.created':             ['admin', 'coordinator'],
  'seed-lot.received':            ['admin', 'coordinator'],

  // --- Allocation ---
  'allocation.created':           ['admin', 'coordinator'],
  'allocation.confirmed':         ['admin', 'coordinator'],

  // --- Nursery ---
  'nursery.submitted':            ['admin', 'coordinator'],
  'nursery.created':              ['admin', 'coordinator'],
  'nursery.approved':             ['admin', 'coordinator'],
  'nursery.rejected':             ['admin', 'coordinator'],
  'batch.received':               ['admin', 'coordinator'],
  'batch.created':                ['admin', 'coordinator'],
  'resource.created':             ['admin', 'coordinator'],
  'grove.created':                ['admin', 'coordinator'],
  'batch.sown':                   ['admin', 'coordinator'],
  'batch.germinated':             ['admin', 'coordinator'],
  'batch.potted':                 ['admin', 'coordinator'],
  'batch.production-submitted':   ['admin', 'coordinator'],
  'batch.production-approved':    ['admin', 'coordinator'],
  'batch.production-returned':    ['admin', 'coordinator'],
  'batch.exhausted':              ['admin', 'coordinator'],

  // --- Distribution ---
  'distribution.created':         ['admin', 'coordinator'],
  'distribution.approved':        ['admin', 'coordinator'],
  'distribution.dispatched':      ['admin', 'coordinator'],
  'distribution.received':        ['admin', 'coordinator'],

  // --- Planting ---
  'event.created':                ['admin', 'coordinator'],
  'site.created':                 ['admin', 'coordinator'],

  // --- Monitoring ---
  'survival.submitted':           ['admin', 'coordinator', 'verifier'],
  'survival.created':             ['admin', 'coordinator', 'verifier'],
  'survival.verified':            ['admin', 'coordinator'],
  'survival.rejected':            ['admin', 'coordinator'],
  'survival.requires_correction': ['admin', 'coordinator'],

  // --- Impact ---
  'grove.published':              ['admin', 'coordinator'],
  'resource.approved':            ['admin', 'coordinator'],

  // --- Community ---
  'member.submitted':             ['admin', 'coordinator'],
  'member.approved':              ['admin', 'coordinator'],
  'member.rejected':              ['admin', 'coordinator'],
  'request.submitted':            ['admin', 'coordinator'],
  'request.under_review':         ['admin', 'coordinator'],
  'request.approved':             ['admin', 'coordinator'],
  'request.rejected':             ['admin', 'coordinator'],
};

/**
 * Returns the roles that should receive a notification for a given event type.
 * Falls back to admin-only if the event type is not explicitly mapped.
 */
export function recipientRoles(eventType: string): string[] {
  return ROUTE[eventType] ?? ['admin'];
}

/**
 * Build a notification event from a module transition.
 * `from` is the status before the transition; `to` is the new status.
 */
export function transitionEvent(
  module: string,
  from: string,
  to: string,
  recordRef: string,
  recordId: string,
  actorId: string,
): NotifyEvent | null {
  // Slug mapping: modules like 'seed-lots' -> event prefix 'seed-lot'
  const singular: Record<string, string> = {
    'mother-trees': 'mother-tree', 'seed-collections': 'seed-collection',
    'seed-lots': 'seed-lot', allocations: 'allocation', nurseries: 'nursery',
    batches: 'batch', distributions: 'distribution', events: 'event',
    sites: 'site', survival: 'survival', groves: 'grove',
    resources: 'resource', members: 'member', requests: 'request',
  };
  const prefix = singular[module] ?? module;
  const type = `${prefix}.${to}`;

  // Decide priority: transitions TO a reviewable state need action
  const ACTION_TARGETS = new Set([
    'submitted', 'under_review', 'allocated', 'requires_correction',
  ]);
  const priority: NotifyPriority = ACTION_TARGETS.has(to) ? 'action' : 'info';
  const label = to.replace(/_/g, ' ');

  return {
    type,
    title: recordRef ? `${recordRef} → ${label}` : `Record ${label}`,
    body: `Status changed from ${from.replace(/_/g, ' ')} to ${label}.`,
    module,
    recordId,
    recordRef,
    actorId,
    priority,
  };
}

/**
 * What a new record of each kind means to the people who must be told.
 * `action` = someone has to review it. `info` = just so they know.
 * Survival checks, distributions, public requests, applications and plantings are also covered by database triggers
 * (they can be created without the app); the duplicate is dropped by the database.
 */
const ON_CREATE: Record<string, { label: string; type: string; priority: NotifyPriority; body: string }> = {
  'mother-trees':     { label: 'mother tree', type: 'mother-tree.created', priority: 'action', body: 'A new mother tree was registered and needs verifying.' },
  'seed-collections': { label: 'seed collection', type: 'seed-collection.created', priority: 'info', body: 'A seed collection was recorded.' },
  'seed-lots':        { label: 'seed lot', type: 'seed-lot.created', priority: 'info', body: 'A seed lot was registered.' },
  allocations:        { label: 'seed allocation', type: 'allocation.created', priority: 'action', body: 'Seed was allocated to a nursery and waits for the nursery to confirm receipt.' },
  nurseries:          { label: 'nursery', type: 'nursery.created', priority: 'action', body: 'A new nursery needs approving.' },
  batches:            { label: 'nursery batch', type: 'batch.created', priority: 'info', body: 'A nursery batch was started.' },
  distributions:      { label: 'distribution', type: 'distribution.created', priority: 'action', body: 'A new distribution needs approval.' },
  survival:           { label: 'survival check', type: 'survival.created', priority: 'action', body: 'A survival check was submitted and needs verifying.' },
  sites:              { label: 'planting site', type: 'site.created', priority: 'info', body: 'A planting site was registered.' },
  resources:          { label: 'resource', type: 'resource.created', priority: 'action', body: 'A resource is waiting to be published.' },
  groves:             { label: 'grove', type: 'grove.created', priority: 'action', body: 'A grove is waiting to be published.' },
};

/** Build a notification event for a new record. Returns null for kinds nobody needs to hear about. */
export function creationEvent(module: string, recordRef: string, recordId: string, actorId: string): NotifyEvent | null {
  const c = ON_CREATE[module];
  if (!c) return null;
  return {
    type: c.type,
    title: recordRef ? `New ${c.label}: ${recordRef}` : `New ${c.label}`,
    body: c.body,
    module, recordId, recordRef, actorId,
    priority: c.priority,
  };
}

/**
 * Events that also go to ONE nursery's responsible operator (never to every operator).
 * The operator is found from the record by the server action.
 */
const NURSERY_TARGETED = new Set([
  'allocation.created', 'nursery.approved', 'nursery.rejected',
  'distribution.approved', 'batch.production-approved', 'batch.production-returned',
]);
export const isNurseryTargeted = (eventType: string) => NURSERY_TARGETED.has(eventType);

/** Events for the steps a nursery records on a batch (sowing, germination, potting, ready report, review). */
export function batchEvent(
  step: 'sown' | 'germinated' | 'potted' | 'production-submitted' | 'production-approved' | 'production-returned',
  recordRef: string, recordId: string, actorId: string, detail = '',
): NotifyEvent {
  const text: Record<typeof step, [string, string, NotifyPriority]> = {
    sown: ['sowing recorded', 'Seed has been sown.', 'info'],
    germinated: ['germination recorded', 'Germination has been counted.', 'info'],
    potted: ['potting recorded', 'Seedlings have been potted into tubes.', 'info'],
    'production-submitted': ['seedlings reported ready', 'The nursery reported seedlings ready. Review the number before it counts as stock.', 'action'],
    'production-approved': ['seedlings approved as stock', 'The reported seedlings are now in stock.', 'info'],
    'production-returned': ['report returned for correction', 'The report was sent back to the nursery.', 'action'],
  };
  const [label, body, priority] = text[step];
  return { type: `batch.${step}`, title: recordRef ? `${recordRef}: ${label}` : `Batch ${label}`, body: detail ? `${body} ${detail}` : body, module: 'batches', recordId, recordRef, actorId, priority };
}

/** Some events only need action from the nursery, not from staff. Staff just get to know about them. */
const STAFF_INFO_ONLY = new Set(['allocation.created']);
export const staffPriority = (evt: NotifyEvent): NotifyPriority => (STAFF_INFO_ONLY.has(evt.type) ? 'info' : evt.priority);


// ── For the settings screen ─────────────────────────────────────────────────────────────────────────
const NOUN: Record<string, string> = {
  'mother-tree': 'Mother tree', 'seed-collection': 'Seed collection', 'seed-lot': 'Seed lot', allocation: 'Seed allocation', nursery: 'Nursery',
  batch: 'Nursery batch', distribution: 'Distribution', event: 'Planting', site: 'Planting site', survival: 'Survival check', grove: 'Grove',
  resource: 'Resource', member: 'Membership application', request: 'Seed request',
};
const VERB: Record<string, string> = {
  created: 'is added', submitted: 'is submitted', verified: 'is verified', approved: 'is approved', rejected: 'is rejected', received: 'is received',
  confirmed: 'is confirmed', dispatched: 'is dispatched', published: 'is published', under_review: 'goes under review', requires_correction: 'is sent back for correction',
  sown: 'is sown', germinated: 'germination is counted', potted: 'is potted', exhausted: 'runs out of stock',
  'production-submitted': 'seedlings are reported ready', 'production-approved': 'seedlings are approved as stock', 'production-returned': 'a ready report is returned',
};

/** "distribution.approved" becomes { group: "Distribution", label: "is approved" }. */
export function describeEvent(type: string): { group: string; label: string } {
  const [prefix, rest = ''] = type.split('.');
  return { group: NOUN[prefix] ?? prefix.replace(/-/g, ' '), label: VERB[rest] ?? rest.replace(/[-_]/g, ' ') };
}

const CREATOR_OUTCOMES: Record<string, [string, string, NotifyPriority]> = {
  requires_correction: ['needs your correction', 'Open it, fix what was asked, and send it again.', 'action'],
  rejected: ['was rejected', 'Open it to see the reason.', 'info'],
  verified: ['was verified', 'It has been checked and accepted.', 'info'],
  approved: ['was approved', 'It has been reviewed and approved.', 'info'],
  confirmed: ['was confirmed', 'It has been confirmed.', 'info'],
  published: ['was published', 'It is now published.', 'info'],
};

/** When someone reviews a record, the person who made it hears the outcome (a correction request is something they must act on). */
export function creatorNotice(module: string, to: string, recordRef: string, recordId: string, actorId: string): NotifyEvent | null {
  const o = CREATOR_OUTCOMES[to];
  if (!o) return null;
  return { type: `creator.${to}`, title: recordRef ? `${recordRef} ${o[0]}` : `Your record ${o[0]}`, body: o[1], module, recordId, recordRef, actorId, priority: o[2] };
}
