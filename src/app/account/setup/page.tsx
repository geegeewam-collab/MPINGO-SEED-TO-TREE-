import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AuthShell } from '@/components/forms/AuthShell';
import { SetupForm } from './SetupForm';

export const instant = false;

/**
 * Where new partners land after confirming their email or signing in with Google.
 * If they already chose a type when signing up, the account is finished here without asking again.
 */
export default async function AccountSetupPage() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/login');
  const { data: p } = await sb.from('profiles').select('role, status').eq('id', user.id).maybeSingle();
  const role = String(p?.role ?? 'pending');
  if (role === 'partner') redirect('/portal');
  if (role !== 'pending' || p?.status === 'suspended') redirect('/dashboard');

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const name = str(meta.full_name) || str(meta.name) || '';
  let notice: string | undefined;
  const type = str(meta.signup_type);
  if ((type === 'organisation' || type === 'individual') && name.trim().length >= 2) {
    const { error } = await sb.rpc('become_partner', { p_type: type, p_name: name, p_org: str(meta.organisation_name) || null, p_phone: str(meta.phone) || null });
    if (!error) redirect('/portal');
    console.error('partner setup error', error.code);
    notice = error.code === 'P0001' ? error.message : 'We could not finish setting up your account automatically. Please confirm your details.';
  }
  return (
    <AuthShell headline="One last step before your portal opens." sub="Tell us who you are so we can set up your account.">
      <div className="w-full max-w-sm">
        <h1 className="text-4xl font-light tracking-tight">Welcome</h1>
        <p className="mt-2 text-sm text-[#46574B]">Signed in as {user.email}. If you work for MRI, do not continue here: ask an administrator to give your account its role.</p>
        <SetupForm name={name} notice={notice} />
      </div>
    </AuthShell>
  );
}
