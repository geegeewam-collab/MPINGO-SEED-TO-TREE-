import { describe, it, expect } from 'vitest';
import { buildDigest, MAX_LISTED } from './digest';

const n = (title: string, priority: 'action' | 'info' = 'info') => ({ title, priority, created_at: '2026-12-16T00:00:00Z' });

describe('daily digest', () => {
  it('sends nothing when nothing is waiting', () => { expect(buildDigest('Amina Otieno', [], 'https://x.org')).toBeNull(); });
  it('puts what needs the person first and says so in the subject', () => {
    const d = buildDigest('Amina Otieno', [n('A seed lot was added'), n('Batch B-1 needs review', 'action')], 'https://x.org/')!;
    expect(d.subject).toBe('1 thing needs you on Mpingo OS');
    expect(d.text.indexOf('Waiting for you')).toBeLessThan(d.text.indexOf('Since yesterday'));
    expect(d.text).toContain('Hello Amina,');
    expect(d.text).toContain('https://x.org/notifications');
  });
  it('uses the updates wording when nothing needs action', () => {
    expect(buildDigest('', [n('One'), n('Two')], 'https://x.org')!.subject).toBe('2 updates on Mpingo OS');
  });
  it('caps a long list', () => {
    const many = Array.from({ length: MAX_LISTED + 4 }, (_, i) => n(`Item ${i}`, 'action'));
    expect(buildDigest('A', many, 'https://x.org')!.text).toContain('…and 4 more');
  });
});
