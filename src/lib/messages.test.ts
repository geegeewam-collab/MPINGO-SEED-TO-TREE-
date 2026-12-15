import { describe, it, expect } from 'vitest';
import { loadMessages, snippet, ago, TEAM_NAME } from './messages';

function fake(messages: Record<string, unknown>[], reads: Record<string, unknown>[], names: { id: string; name: string }[]) {
  const q = (rows: unknown[]) => { const o: Record<string, unknown> = {}; for (const m of ['select', 'eq', 'order', 'limit']) o[m] = () => o; o.then = (r: (v: unknown) => void) => r({ data: rows, error: null }); return o; };
  return { from: (t: string) => (t === 'messages' ? q(messages) : q(reads)), rpc: () => Promise.resolve({ data: names }) } as never;
}
const msgs = [
  { id: 'm1', body: 'Hello', sender_id: 'me', created_at: '2026-12-01T10:00:00Z' },
  { id: 'm2', body: 'Hi back', sender_id: 'ann', created_at: '2026-12-01T10:05:00Z' },
  { id: 'm3', body: 'Thanks', sender_id: 'me', created_at: '2026-12-01T10:10:00Z' },
];
const reads = [{ user_id: 'ann', last_read_at: '2026-12-01T10:07:00Z' }, { user_id: 'me', last_read_at: '2026-12-01T10:10:00Z' }];
const names = [{ id: 'ann', name: 'Ann Wanjiru' }, { id: 'me', name: 'Me' }];

describe('conversation view', () => {
  it('marks only your messages as seen, and only those sent before the other person last looked', async () => {
    const out = await loadMessages(fake(msgs, reads, names), 't', 'me');
    expect(out[0]).toMatchObject({ mine: true, senderName: 'You', seenBy: ['Ann Wanjiru'] });
    expect(out[1]).toMatchObject({ mine: false, senderName: 'Ann Wanjiru', seenBy: [] });
    expect(out[2].seenBy).toEqual([]); // sent after Ann last opened it
  });
  it('shows staff to a partner only as the MRI team', async () => {
    const out = await loadMessages(fake(msgs, reads, names), 't', 'me', true);
    expect(out[1].senderName).toBe(TEAM_NAME);
    expect(out[0].seenBy).toEqual([TEAM_NAME]);
  });
  it('returns nothing, rather than crashing, when the messages cannot be loaded', async () => {
    const broken = { from: () => { const o: Record<string, unknown> = {}; for (const m of ['select', 'eq', 'order', 'limit']) o[m] = () => o; o.then = (r: (v: unknown) => void) => r({ data: null, error: { code: '42P01' } }); return o; }, rpc: () => Promise.resolve({ data: [] }) } as never;
    expect(await loadMessages(broken, 't', 'me')).toEqual([]);
  });
});

describe('message helpers', () => {
  it('shortens previews on one line', () => {
    expect(snippet('a\n\n b   c')).toBe('a b c');
    expect(snippet('x'.repeat(200), 10)).toHaveLength(10);
  });
  it('words recent times plainly', () => {
    const now = new Date('2026-12-16T12:00:00Z');
    expect(ago('2026-12-16T11:59:40Z', now)).toBe('just now');
    expect(ago('2026-12-16T11:30:00Z', now)).toBe('30 min ago');
    expect(ago('2026-12-16T09:00:00Z', now)).toBe('3 h ago');
    expect(ago('2026-12-14T12:00:00Z', now)).toBe('2 d ago');
  });
});
