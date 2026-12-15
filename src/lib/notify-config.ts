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
const ROUTE: Record<string, string[]> = {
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
 * Build a notification event for a new record creation.
 * Returns null for modules where new records don't need notification.
 */
export function creationEvent(
  module: string,
  recordRef: string,
  recordId: string,
  actorId: string,
): NotifyEvent | null {
  // Only notify on creation for modules where the new record needs review/approval
  const NOTIFY_ON_CREATE = new Set([
    'distributions', 'survival', 'requests', 'members', 'nurseries', 'resources', 'groves', 'allocations',
  ]);
  if (!NOTIFY_ON_CREATE.has(module)) return null;

  const singular: Record<string, string> = {
    distributions: 'distribution', survival: 'survival check',
    requests: 'seed request', members: 'member application', allocations: 'seed allocation',
    nurseries: 'nursery', resources: 'resource', groves: 'grove',
  };
  const label = singular[module] ?? module.replace(/-/g, ' ');
  const prefix = label.replace(/ /g, '-');
  const type = `${prefix === 'member-application' ? 'member' : prefix === 'survival-check' ? 'survival' : prefix === 'seed-request' ? 'request' : prefix === 'seed-allocation' ? 'allocation' : prefix}.created`;

  return {
    type,
    title: recordRef ? `New ${label}: ${recordRef}` : `New ${label} submitted`,
    body: `A new ${label} has been created and needs attention.`,
    module,
    recordId,
    recordRef,
    actorId,
    priority: 'action',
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
