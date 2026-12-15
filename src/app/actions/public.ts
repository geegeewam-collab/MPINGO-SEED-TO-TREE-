'use server';
import { z } from 'zod';
import { headers } from 'next/headers';
import { createHash } from 'node:crypto';
import { createClient } from '@/lib/supabase/server';
import { sendEmail, notifyStaff } from '@/lib/notify';

export interface FormState { status: 'idle' | 'success' | 'error'; message?: string; fieldErrors?: Record<string, string>; reference?: string }

// A blank optional field arrives as '' from the browser. Treat it as "not given", not as 0 or an invalid choice.
const blankAsMissing = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const optional = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
// Kenya phone: +254XXXXXXXXX or 07XXXXXXXX or 01XXXXXXXX
const kenyaPhone = z.string().trim().min(10, 'Enter a valid phone number').max(15).regex(
  /^(\+254|0)[17]\d{8}$/,
  'Enter a Kenyan phone number starting with +254, 07 or 01'
);

const memberSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your name').max(120),
  organisation_name: optional(150),
  email: z.string().trim().email('Enter a valid email address').max(200),
  phone: kenyaPhone,
  applicant_type: z.enum(['grower', 'nursery', 'researcher', 'organisation', 'student', 'other']),
  county: z.string().trim().min(2, 'Enter your county or region').max(100),
  ward: optional(100),
  location_details: optional(300),
  experience_notes: optional(1000),
  participation_goal: optional(1000),
  directory_opt_in: z.literal('on').optional(),
  consent: z.literal('on', { error: 'Please confirm that we may store and use your details to review this application' }),
});

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://mpingo-seed-to-tree.vercel.app';

const requestSchema = z.object({
  requester_name: z.string().trim().min(2, 'Enter your name').max(120),
  email: z.string().trim().email('Enter a valid email address').max(200),
  phone: kenyaPhone,
  organisation_name: optional(150),
  organization_type: z.enum(['individual', 'school', 'community_group', 'farmer_coop', 'ngo', 'government']),
  request_type: z.enum(['seeds', 'seedlings']),
  species_preference: z.string().trim().max(500).optional().transform((v) => v ? v.split(',').map(s => s.trim()).filter(Boolean) : null),
  requested_quantity: z.coerce.number({ error: 'Enter a quantity' }).int('Use a whole number').positive('Quantity must be more than zero').max(1_000_000),
  unit: z.enum(['kg', 'seeds', 'seedlings']),
  intended_use: z.string().trim().min(5, 'Tell us briefly what you plan to do with them').max(1000),
  land_area_acres: z.preprocess(blankAsMissing, z.coerce.number().positive('Enter a positive number').max(100_000).optional()).transform((v) => v ?? null),
  land_tenure: z.preprocess(blankAsMissing, z.enum(['owned', 'leased', 'communal', 'government']).optional()).transform((v) => v ?? null),
  county: z.string().trim().min(2, 'Enter the county where they will be grown').max(100),
  ward: optional(100),
  destination_details: optional(300),
  desired_date: optional(10),
});

type Db = Awaited<ReturnType<typeof createClient>>;
// At most five submissions per hour from one connection. The address is stored only as a salted hash.
async function withinLimit(supabase: Db, kind: string): Promise<boolean> {
  const h = await headers();
  const ip = (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
  const key = createHash('sha256').update(ip + (process.env.THROTTLE_SALT ?? 'mpingo')).digest('hex');
  const { data, error } = await supabase.rpc('allow_submission', { p_key: key, p_kind: kind, p_limit: 5, p_window: '1 hour' });
  if (error) { console.error('throttle check failed', error.code); return true; }
  return data !== false;
}
const TOO_MANY: FormState = { status: 'error', message: 'Too many submissions from your connection. Please try again in an hour.' };

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

const FAILED: FormState = { status: 'error', message: 'We could not save this just now. Nothing was submitted, so please try again in a moment.' };

export async function submitMembership(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = Object.fromEntries(formData);
  if (raw.website) return { status: 'success' }; // hidden spam trap: pretend success, store nothing
  const parsed = memberSchema.safeParse(raw);
  if (!parsed.success) return { status: 'error', message: 'Please check the highlighted fields.', fieldErrors: fieldErrors(parsed.error) };
  const { consent: _consent, directory_opt_in, ...d } = parsed.data;
  void _consent;
  const supabase = await createClient();
  if (!(await withinLimit(supabase, 'join'))) return TOO_MANY;
  const { data: row, error } = await supabase.from('member_applications').insert({ ...d, directory_opt_in: directory_opt_in === 'on', consent_to_data_handling: true, status: 'pending' }).select('reference').single();
  if (error) { console.error('member application insert failed', error.code); return FAILED; }
  await sendEmail(d.email, 'We received your application', `Hello ${d.full_name},\n\nThank you for applying to join the Mpingo restoration network. Your reference number is ${row.reference}. Check your application any time: ${SITE}/track?ref=${row.reference}\n\nA coordinator will review your application and contact you.\n\nMpingo Restoration Initiative network`);
  void notifyStaff(`New membership application ${row.reference}`, `${d.full_name} (${d.applicant_type}) applied to join the network.\n\nCounty: ${d.county}${d.ward ? `, Ward: ${d.ward}` : ''}\nEmail: ${d.email}\nPhone: ${d.phone}\n\nLog in to review: /management/members`);
  return { status: 'success', reference: row.reference };
}

export async function submitSeedRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = Object.fromEntries(formData);
  if (raw.website) return { status: 'success' };
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return { status: 'error', message: 'Please check the highlighted fields.', fieldErrors: fieldErrors(parsed.error) };
  const d = parsed.data;
  if (d.request_type === 'seedlings' && d.unit !== 'seedlings') return { status: 'error', message: 'Please check the highlighted fields.', fieldErrors: { unit: 'Seedlings are counted in seedlings' } };
  if (d.request_type === 'seeds' && d.unit === 'seedlings') return { status: 'error', message: 'Please check the highlighted fields.', fieldErrors: { unit: 'Seeds are counted in kg or seeds' } };
  const supabase = await createClient();
  if (!(await withinLimit(supabase, 'request'))) return TOO_MANY;
  const { data: row, error } = await supabase.from('seed_requests').insert({ ...d, is_organisation: d.organisation_name !== null, status: 'submitted' }).select('reference').single();
  if (error) { console.error('seed request insert failed', error.code); return FAILED; }
  await sendEmail(d.email, 'We received your seed request', `Hello ${d.requester_name},\n\nThank you. We received your request for ${d.requested_quantity} ${d.unit}. Your reference number is ${row.reference}. Check status any time: ${SITE}/track?ref=${row.reference}\n\nA coordinator will check availability and contact you. This is a request, not a confirmed allocation.\n\nMpingo Restoration Initiative network`);
  void notifyStaff(`New seed request ${row.reference}`, `${d.requester_name} requested ${d.requested_quantity} ${d.unit} (${d.request_type}).\n\nCounty: ${d.county}${d.ward ? `, Ward: ${d.ward}` : ''}\nUse: ${d.intended_use}\nEmail: ${d.email}\nPhone: ${d.phone}\n\nLog in to review: /network/requests`);
  return { status: 'success', reference: row.reference };
}

// ──────────────────────────────────────────────────────────────
// Public status tracker
// ──────────────────────────────────────────────────────────────

type TrackResult = {
  found: boolean;
  kind?: 'request' | 'application';
  reference?: string;
  name?: string;
  type?: string;
  status?: string;
  submitted_at?: string;
  reviewed_at?: string;
  review_notes?: string;
};

export async function trackReference(ref: string): Promise<TrackResult> {
  const supabase = await createClient();
  const clean = ref.trim().toUpperCase();

  // Try seed requests first (REQ-xxxxxx)
  if (clean.startsWith('REQ')) {
    const { data } = await supabase.rpc('check_request_status', { p_reference: clean });
    if (data && data.length > 0) {
      const r = data[0];
      return {
        found: true,
        kind: 'request',
        reference: r.reference,
        name: r.requester_name,
        type: r.request_type,
        status: r.status,
        submitted_at: r.submitted_at,
        reviewed_at: r.reviewed_at,
        review_notes: r.review_notes,
      };
    }
  }

  // Try membership applications (APP-xxxxxx)
  if (clean.startsWith('APP')) {
    const { data } = await supabase.rpc('check_application_status', { p_reference: clean });
    if (data && data.length > 0) {
      const r = data[0];
      return {
        found: true,
        kind: 'application',
        reference: r.reference,
        name: r.full_name,
        type: r.applicant_type,
        status: r.status,
        submitted_at: r.submitted_at,
        reviewed_at: r.reviewed_at,
        review_notes: r.review_notes,
      };
    }
  }

  // Try both if prefix doesn't match (user might not know)
  if (!clean.startsWith('REQ') && !clean.startsWith('APP')) {
    const { data: reqData } = await supabase.rpc('check_request_status', { p_reference: clean });
    if (reqData && reqData.length > 0) {
      const r = reqData[0];
      return { found: true, kind: 'request', reference: r.reference, name: r.requester_name, type: r.request_type, status: r.status, submitted_at: r.submitted_at, reviewed_at: r.reviewed_at, review_notes: r.review_notes };
    }
    const { data: appData } = await supabase.rpc('check_application_status', { p_reference: clean });
    if (appData && appData.length > 0) {
      const r = appData[0];
      return { found: true, kind: 'application', reference: r.reference, name: r.full_name, type: r.applicant_type, status: r.status, submitted_at: r.submitted_at, reviewed_at: r.reviewed_at, review_notes: r.review_notes };
    }
  }

  return { found: false };
}
