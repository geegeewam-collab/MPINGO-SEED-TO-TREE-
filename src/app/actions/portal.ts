'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { accountSchema, signUpSchema } from '@/lib/portal';
import type { FormState } from './public';

type Db = Awaited<ReturnType<typeof createClient>>;

async function origin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  return `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
}

function errorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) { const k = String(i.path[0] ?? 'form'); if (!out[k]) out[k] = i.message; }
  return out;
}

async function allowed(sb: Db, kind: string, limit: number): Promise<boolean> {
  const h = await headers();
  const ip = (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
  const key = createHash('sha256').update(ip + (process.env.THROTTLE_SALT ?? 'mpingo')).digest('hex');
  const { data, error } = await sb.rpc('allow_submission', { p_key: key, p_kind: kind, p_limit: limit, p_window: '1 hour' });
  if (error) return true;
  return data !== false;
}

function setupMessage(e: { code?: string; message: string }): string {
  if (e.code === 'P0001') return e.message;
  console.error('partner setup error', e.code);
  if (e.code === '22P02' || e.code === '42883' || e.code === 'PGRST202') return 'The partner portal needs a database update first. Please tell the MRI team.';
  return 'We could not finish setting up your account. Please try again.';
}

/** Create a partner account with an email address and password. */
export async function signUpPartner(_prev: FormState, formData: FormData): Promise<FormState> {
  if (formData.get('website')) return { status: 'success', message: 'Check your email.' }; // spam trap
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: 'error', message: 'Please check the highlighted fields.', fieldErrors: errorsOf(parsed.error) };
  const d = parsed.data;
  const sb = await createClient();
  if (!(await allowed(sb, 'signup', 5))) return { status: 'error', message: 'Too many sign-up attempts from your connection. Please try again in an hour.' };
  const { data, error } = await sb.auth.signUp({
    email: d.email, password: d.password,
    options: {
      emailRedirectTo: `${await origin()}/auth/confirm?next=/account/setup`,
      data: { full_name: d.full_name, signup_type: d.account_type, organisation_name: d.organisation_name ?? '', phone: d.phone ?? '' },
    },
  });
  if (error) {
    console.error('partner sign-up failed', error.status, error.code);
    if (error.code === 'signup_disabled') return { status: 'error', message: 'New accounts are not being opened right now. Please contact the MRI team.' };
    if (error.code === 'weak_password') return { status: 'error', message: 'That password is too easy to guess. Try a longer one.', fieldErrors: { password: 'Choose a stronger password' } };
    if (error.status === 429) return { status: 'error', message: 'Too many attempts. Please wait a few minutes and try again.' };
    return { status: 'error', message: 'We could not create your account. Please check your details and try again.' };
  }
  // Signed straight in (email confirmation is switched off): finish setting up now.
  if (data.session) {
    const { error: e2 } = await sb.rpc('become_partner', { p_type: d.account_type, p_name: d.full_name, p_org: d.organisation_name ?? null, p_phone: d.phone ?? null });
    if (e2) return { status: 'error', message: setupMessage(e2) };
    redirect('/portal');
  }
  // Same message whether or not the address already had an account, so this form cannot be used to find out who does.
  return { status: 'success', message: 'Check your email. We sent you a link to confirm your address and open your account.' };
}

/** Second step for people who arrive without choosing a type (Google sign-in, or sign-in from the staff page). */
export async function completeSetup(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = accountSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: 'error', message: 'Please check the highlighted fields.', fieldErrors: errorsOf(parsed.error) };
  const d = parsed.data;
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { status: 'error', message: 'Please sign in again.' };
  const { error } = await sb.rpc('become_partner', { p_type: d.account_type, p_name: d.full_name, p_org: d.organisation_name ?? null, p_phone: d.phone ?? null });
  if (error) return { status: 'error', message: setupMessage(error) };
  redirect('/portal');
}

/** Sign in or sign up with Google. Needs the Google provider switched on in Supabase. */
export async function continueWithGoogle(): Promise<void> {
  const sb = await createClient();
  const { data, error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${await origin()}/auth/confirm?next=/account/setup` } });
  if (error || !data.url) { console.error('google sign-in failed', error?.status); redirect('/login?google=unavailable'); }
  redirect(data.url);
}

const requestSchema = z.object({
  organization_type: z.enum(['individual', 'school', 'community_group', 'farmer_coop', 'ngo', 'government']),
  request_type: z.enum(['seeds', 'seedlings']),
  species_preference: z.string().trim().max(500).optional().transform((v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : null)),
  requested_quantity: z.coerce.number({ error: 'Enter a quantity' }).int('Use a whole number').positive('Quantity must be more than zero').max(1_000_000),
  unit: z.enum(['kg', 'seeds', 'seedlings']),
  intended_use: z.string().trim().min(5, 'Tell us briefly what you plan to do with them').max(1000),
  land_area_acres: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.coerce.number().positive('Enter a positive number').max(100_000).optional()).transform((v) => v ?? null),
  land_tenure: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.enum(['owned', 'leased', 'communal', 'government']).optional()).transform((v) => v ?? null),
  county: z.string().trim().min(2, 'Enter the county where they will be grown').max(100),
  ward: z.string().trim().max(100).optional().transform((v) => v || null),
  destination_details: z.string().trim().max(300).optional().transform((v) => v || null),
  desired_date: z.string().trim().max(10).optional().transform((v) => v || null),
});

/** A partner asks for seed or seedlings. Their name and contact details come from their account, not the form. */
export async function submitPortalRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = requestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: 'error', message: 'Please check the highlighted fields.', fieldErrors: errorsOf(parsed.error) };
  const d = parsed.data;
  if (d.request_type === 'seedlings' && d.unit !== 'seedlings') return { status: 'error', message: 'Please check the highlighted fields.', fieldErrors: { unit: 'Seedlings are counted in seedlings' } };
  if (d.request_type === 'seeds' && d.unit === 'seedlings') return { status: 'error', message: 'Please check the highlighted fields.', fieldErrors: { unit: 'Seeds are counted in kg or seeds' } };
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { status: 'error', message: 'Please sign in again.' };
  const { data: p } = await sb.from('profiles').select('full_name, email, phone, organisation_name, role').eq('id', user.id).maybeSingle();
  if (!p || p.role !== 'partner') return { status: 'error', message: 'Only partner accounts can make requests here.' };
  if (!p.phone) return { status: 'error', message: 'Add a phone number to your account first, so the team can reach you about deliveries.', fieldErrors: { form: 'phone' } };
  if (!(await allowed(sb, 'request', 5))) return { status: 'error', message: 'Too many requests from your connection. Please try again in an hour.' };
  // No "returning" here: a partner has no direct read access to the requests table, so the reference is read back through their portal view.
  const { error } = await sb.from('seed_requests').insert({
    ...d, requester_name: p.full_name || p.email, email: p.email, phone: p.phone,
    organisation_name: p.organisation_name || null, is_organisation: !!p.organisation_name, status: 'submitted',
  });
  if (error) { console.error('portal request insert failed', error.code); return { status: 'error', message: 'We could not save this just now. Nothing was submitted, so please try again.' }; }
  const { data: mine } = await sb.rpc('portal_requests');
  const reference = (mine as { reference: string }[] | null)?.[0]?.reference;
  // The database tells staff about every new request (trigger from migration 0032), so nothing more to send here.
  revalidatePath('/portal', 'layout');
  return { status: 'success', message: 'Request received.', reference };
}

/** Add or change the phone number on a partner's own account. */
export async function savePhone(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ phone: z.string().trim().regex(/^(\+254|0)[17]\d{8}$/, 'Enter a Kenyan phone number starting with +254, 07 or 01') }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: 'error', message: parsed.error.issues[0]?.message ?? 'Check the number.', fieldErrors: { phone: parsed.error.issues[0]?.message ?? '' } };
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { status: 'error', message: 'Please sign in again.' };
  const { data: p } = await sb.from('profiles').select('full_name, account_type, organisation_name').eq('id', user.id).maybeSingle();
  const { error } = await sb.rpc('become_partner', { p_type: p?.account_type ?? 'individual', p_name: p?.full_name ?? '', p_org: p?.organisation_name ?? null, p_phone: parsed.data.phone });
  if (error) return { status: 'error', message: setupMessage(error) };
  revalidatePath('/portal', 'layout');
  return { status: 'success', message: 'Saved.' };
}
