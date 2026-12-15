import { describe, it, expect } from 'vitest';
import { loadAssignments } from './assignments';
import { isSettingsPath, settingsNav } from '@/components/layout/nav';

function fakeClient(rows: Record<string, unknown>[]) {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'order', 'limit', 'eq']) q[m] = () => q;
  q.then = (res: (v: unknown) => void) => res({ data: rows, error: null });
  return { from: () => q, rpc: () => Promise.resolve({ data: [{ id: 'u2', name: 'Wanjiru' }, { id: 'u1', name: 'Me' }] }) } as never;
}

describe('assignments', () => {
  const base = { module: 'distributions', record_id: 'r1', record_ref: 'DIST-1', instruction: 'Check quantity', assignee_id: 'u2', assigned_by: 'u1', due_on: '2026-12-01', target_status: 'approved', status: 'open' };
  it('flags overdue work and who may finish or withdraw it', async () => {
    const [a] = await loadAssignments(fakeClient([{ ...base, id: 'a1' }]), { id: 'u1', role: 'coordinator' }, '2026-12-16');
    expect(a.overdue).toBe(true);
    expect(a.assigneeName).toBe('Wanjiru');
    expect(a.canWithdraw).toBe(true);
    expect(a.untilLabel).toBe('approved');
    expect(a.href).toBe('/production/distributions/r1');
  });
  it('lets the assignee finish but not withdraw', async () => {
    const [a] = await loadAssignments(fakeClient([{ ...base, id: 'a1', due_on: null }]), { id: 'u2', role: 'nursery_operator' }, '2026-12-16');
    expect(a.canFinish).toBe(true);
    expect(a.canWithdraw).toBe(false);
    expect(a.overdue).toBe(false);
  });
  it('lists done work as closed', async () => {
    const [a] = await loadAssignments(fakeClient([{ ...base, id: 'a1', status: 'done' }]), { id: 'u1', role: 'admin' }, '2026-12-16');
    expect(a.canFinish).toBe(false);
    expect(a.overdue).toBe(false);
  });
});

describe('work navigation', () => {
  it('shows the sidebar for notifications, inbox and assignments', () => {
    expect(isSettingsPath('/notifications')).toBe(true);
    expect(isSettingsPath('/assignments')).toBe(true);
    expect(isSettingsPath('/inbox/abc')).toBe(true);
    expect(settingsNav[0].items.map((i) => i.href)).toEqual(['/notifications', '/inbox', '/assignments']);
  });
});
