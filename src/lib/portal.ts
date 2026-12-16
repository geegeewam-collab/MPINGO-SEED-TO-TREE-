import { z } from 'zod';

/** Kenya phone: +254XXXXXXXXX or 07XXXXXXXX or 01XXXXXXXX */
export const kenyaPhone = z.string().trim().regex(/^(\+254|0)[17]\d{8}$/, 'Enter a Kenyan phone number starting with +254, 07 or 01');

const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

export const accountSchema = z.object({
  account_type: z.enum(['organisation', 'individual'], { error: 'Choose organisation or individual' }),
  full_name: z.string().trim().min(2, 'Enter your name').max(120),
  organisation_name: z.preprocess(blank, z.string().trim().max(150).optional()),
  phone: z.preprocess(blank, kenyaPhone.optional()),
}).refine((v) => v.account_type !== 'organisation' || !!v.organisation_name, { path: ['organisation_name'], message: 'Enter the name of your organisation' });

export const signUpSchema = accountSchema.safeExtend({
  email: z.string().trim().email('Enter a valid email address').max(200),
  password: z.string().min(10, 'Use at least 10 characters').max(128),
  consent: z.literal('on', { error: 'Please confirm that we may store your details so we can handle your requests' }),
});

/** Where a portal notification should take the partner. */
export function portalHref(type: string, module: string): string {
  if (module === 'messages' || type.startsWith('message.')) return '/portal/messages';
  if (type === 'portal.request') return '/portal/requests';
  if (type === 'portal.delivery' || type === 'reminder.delivery') return '/portal/distributions';
  if (type === 'portal.survival') return '/portal/reports';
  return '/portal';
}

export const REQUEST_STATUS_LABEL: Record<string, string> = {
  submitted: 'Received', under_review: 'Being reviewed', approved: 'Approved', rejected: 'Not approved', fulfilled: 'Complete', cancelled: 'Cancelled',
};
