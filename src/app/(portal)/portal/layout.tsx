import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { PortalHeader } from '@/components/layout/PortalHeader';

/** The partner portal. Only partner accounts are let in; everyone else goes where they belong. */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/login');
  const { data: p } = await sb.from('profiles').select('full_name, organisation_name, role').eq('id', user.id).maybeSingle();
  const role = String(p?.role ?? 'pending');
  if (role === 'pending') redirect('/account/setup');
  if (role !== 'partner') redirect('/dashboard');
  return (
    <div className="min-h-screen bg-background">
      <PortalHeader name={String(p?.organisation_name || p?.full_name || user.email || 'Partner')} />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
