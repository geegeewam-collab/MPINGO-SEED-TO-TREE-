import { describe, it, expect } from 'vitest';
import { signUpSchema, accountSchema, portalHref } from './portal';

const base = { account_type: 'individual', full_name: 'Wanjiru Kamau', email: 'w@example.com', password: 'a-long-password', consent: 'on' };

describe('partner sign-up', () => {
  it('accepts an individual with no phone or organisation', () => {
    expect(signUpSchema.safeParse(base).success).toBe(true);
  });
  it('requires an organisation name for organisations', () => {
    const r = signUpSchema.safeParse({ ...base, account_type: 'organisation' });
    expect(r.success).toBe(false);
    expect(signUpSchema.safeParse({ ...base, account_type: 'organisation', organisation_name: 'Taita Green Group' }).success).toBe(true);
  });
  it('treats a blank phone as not given but rejects a bad one', () => {
    expect(signUpSchema.safeParse({ ...base, phone: '' }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...base, phone: '12345' }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...base, phone: '0712345678' }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...base, phone: '+254112345678' }).success).toBe(true);
  });
  it('needs a strong enough password and consent', () => {
    expect(signUpSchema.safeParse({ ...base, password: 'short' }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...base, consent: undefined }).success).toBe(false);
  });
  it('never lets a visitor choose a staff role', () => {
    const r = accountSchema.safeParse({ account_type: 'admin', full_name: 'Eve' });
    expect(r.success).toBe(false);
  });
});

describe('portal links', () => {
  it('sends each kind of update to the right page', () => {
    expect(portalHref('portal.request', 'portal')).toBe('/portal/requests');
    expect(portalHref('portal.delivery', 'portal')).toBe('/portal/distributions');
    expect(portalHref('portal.survival', 'portal')).toBe('/portal/reports');
    expect(portalHref('message.portal', 'messages')).toBe('/portal/messages');
  });
});
