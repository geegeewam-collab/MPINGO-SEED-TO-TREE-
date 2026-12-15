import { describe, it, expect } from 'vitest';
import { transitionEvent, creationEvent, recipientRoles, isNurseryTargeted } from './notify-config';
import { MODULES } from './modules';

describe('notification routing', () => {
  it('names events with singular prefixes', () => {
    expect(transitionEvent('allocations', 'pending', 'confirmed', 'AL-1', 'id', 'u')?.type).toBe('allocation.confirmed');
    expect(transitionEvent('requests', 'submitted', 'under_review', 'R-1', 'id', 'u')?.priority).toBe('action');
  });
  it('sends creation notices only for records that need review', () => {
    expect(creationEvent('mother-trees', 'MT-1', 'id', 'u')).toBeNull();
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
