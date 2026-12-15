import { describe, it, expect } from 'vitest';
import { transitionEvent, creationEvent, batchEvent, staffPriority, recipientRoles, isNurseryTargeted } from './notify-config';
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
