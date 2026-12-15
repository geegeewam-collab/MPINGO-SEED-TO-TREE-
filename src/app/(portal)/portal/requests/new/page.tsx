import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { PortalTitle } from '@/components/modules/PortalBits';
import { PortalRequestForm, SavePhoneForm } from '@/components/modules/PortalForms';

export const instant = false;

export default async function NewPortalRequest() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  const { data: p } = await sb.from('profiles').select('phone, account_type').eq('id', user?.id ?? '').maybeSingle();
  return (
    <>
      <Link href="/portal/requests" className="text-sm text-muted-foreground hover:text-foreground">Back to my requests</Link>
      <PortalTitle title="Request seed or seedlings" sub="Tell us what you would like to grow and where. Requests are reviewed against available, verified supply." />
      {!p?.phone ? <SavePhoneForm /> : <PortalRequestForm isOrganisation={p?.account_type === 'organisation'} />}
    </>
  );
}
