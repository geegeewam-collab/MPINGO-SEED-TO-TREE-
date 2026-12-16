import { describe, it, expect } from 'vitest';
import { transitionEvent, creationEvent, batchEvent, staffPriority, recipientRoles, isNurseryTargeted, ROUTE, describeEvent, creatorNotice } from './notify-config';
import { MODULES, recordCreator } from './modules';

describe('notification routing', () => {
  it('names events with singular prefixes', () => {
    expect(transitionEvent('allocations', 'pending', 'confirmed', 'AL-1', 'id', 'u')?.type).toBe('allocation.confirmed');
    expect(transitionEvent('requests', 'submitted', 'under_review', 'R-1', 'id', 'u')?.priority).toBe('action');
  });
  it('sends creation notices only for records that need review', () => {
    expect(creationEvent('stakeholders', 'S-1', 'id', 'u')).toBeNull();
    expect(creationEvent('mother-trees', 'MT-1', 'id', 'u')?.priority).toBe('action');
    expect(creationEvent('survival', 'SC-1', 'id', 'u')?.type).toBe('survival.created');
    expect(creationEvent('allocations', 'AL-1', 'id', 'u')?.type).toBe('allocation.created');
  });
  it('never broadcasts to every nursery operator', () => {
    for (const t of ['allocation.created', 'nursery.approved', 'distribution.approved']) {
      expect(recipientRoles(t)).not.toContain('nursery_operator');
    }
    expect(isNurseryTargeted('allocation.created')).toBe(true);
  });
  it('unmapped events fall back to admin', () => {
    expect(recipientRoles('something.new')).toEqual(['admin']);
  });
});

describe('separation of duties', () => {
  it('flags every approve/verify/publish decision as notSelf', () => {
    const decisions = ['approved', 'verified', 'published', 'confirmed', 'under_review', 'requires_correction'];
    const missing: string[] = [];
    for (const m of MODULES) for (const t of m.transitions ?? []) {
      if (m.slug === 'distributions' && t.to === 'approved' && !t.notSelf) missing.push(`${m.slug}:${t.to}`);
      if (decisions.includes(t.to) && m.slug !== 'allocations' && !t.notSelf && !(m.slug === 'resources' && t.from[0] === 'approved')) missing.push(`${m.slug}:${t.to}`);
    }
    expect(missing).toEqual([]);
  });
});

describe('batch step events', () => {
  it('asks staff to review a ready report and tells them about the other steps', () => {
    expect(batchEvent('production-submitted', 'B-1', 'id', 'u').priority).toBe('action');
    expect(batchEvent('sown', 'B-1', 'id', 'u').priority).toBe('info');
    expect(recipientRoles('batch.production-submitted')).toContain('admin');
    expect(isNurseryTargeted('batch.production-approved')).toBe(true);
  });
  it('allocation notices ask the nursery to act, and only inform staff', () => {
    const e = creationEvent('allocations', '', 'id', 'u')!;
    expect(e.priority).toBe('action');
    expect(staffPriority(e)).toBe('info');
  });
});

describe('recordCreator', () => {
  it('finds the creator column, the observer, or the allocator', () => {
    expect(recordCreator({ created_by: 'a' })).toBe('a');
    expect(recordCreator({ observer_id: 'b' })).toBe('b');
    expect(recordCreator({ allocated_by: 'c' })).toBe('c');
    expect(recordCreator({})).toBeNull();
  });
});



describe('settings screen coverage', () => {
  it('has a default route for every event the app can create', () => {
    const mods = ['mother-trees', 'seed-collections', 'seed-lots', 'allocations', 'nurseries', 'batches', 'distributions', 'survival', 'sites', 'resources', 'groves'];
    for (const m of mods) { const e = creationEvent(m, 'X-1', 'id', 'u'); expect(e && ROUTE[e.type], `${m} has no default route`).toBeTruthy(); }
    for (const s of ['sown', 'germinated', 'potted', 'production-submitted', 'production-approved', 'production-returned'] as const) {
      expect(ROUTE[batchEvent(s, 'B-1', 'id', 'u').type], `batch ${s} has no default route`).toBeTruthy();
    }
  });
  it('always keeps the administrator in every default route', () => {
    for (const [type, roles] of Object.entries(ROUTE)) expect(roles, type).toContain('admin');
  });
  it('words events for people', () => {
    expect(describeEvent('distribution.approved')).toEqual({ group: 'Distribution', label: 'is approved' });
    expect(describeEvent('batch.production-submitted').label).toBe('seedlings are reported ready');
    expect(describeEvent('mother-tree.created').group).toBe('Mother tree');
  });
});

describe('telling the person who made the record', () => {
  it('asks them to act when a record is sent back', () => {
    const n = creatorNotice('survival', 'requires_correction', 'SURV-1', 'id', 'reviewer');
    expect(n).toMatchObject({ type: 'creator.requires_correction', priority: 'action', recordRef: 'SURV-1' });
    expect(n?.title).toContain('needs your correction');
  });
  it('only informs them of approvals and rejections', () => {
    expect(creatorNotice('requests', 'rejected', 'REQ-1', 'id', 'u')?.priority).toBe('info');
    expect(creatorNotice('survival', 'verified', 'SURV-1', 'id', 'u')?.priority).toBe('info');
  });
  it('says nothing for statuses that are not a review outcome', () => {
    expect(creatorNotice('batches', 'sowing', 'B-1', 'id', 'u')).toBeNull();
    expect(creatorNotice('distributions', 'dispatched', 'D-1', 'id', 'u')).toBeNull();
  });
});
