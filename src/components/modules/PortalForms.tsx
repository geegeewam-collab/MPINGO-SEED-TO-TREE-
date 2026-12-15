"use client";
import { useActionState } from 'react';
import { submitPortalRequest, savePhone } from '@/app/actions/portal';
import type { FormState } from '@/app/actions/public';
import { Field, inputClass } from '@/components/forms/Field';
import { KENYA_COUNTIES } from '@/lib/modules';
import Link from 'next/link';

const idle: FormState = { status: 'idle' };

export function SavePhoneForm() {
  const [state, action, pending] = useActionState(savePhone, idle);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3 rounded-xl border border-gold bg-gold/10 p-4">
      <div className="min-w-48 flex-1"><Field label="Add your phone number" name="phone" error={state.fieldErrors?.phone} hint="The team uses it to arrange deliveries. You need it before you can make a request.">
        <input id="phone" name="phone" type="tel" placeholder="07XXXXXXXX" autoComplete="tel" className={inputClass} /></Field></div>
      <button disabled={pending} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">{pending ? 'Saving…' : 'Save number'}</button>
      {state.status === 'success' && <p role="status" className="w-full text-sm font-medium text-success">{state.message}</p>}
    </form>
  );
}

export function PortalRequestForm({ isOrganisation }: { isOrganisation: boolean }) {
  const [state, action, pending] = useActionState(submitPortalRequest, idle);
  const e = state.fieldErrors ?? {};
  if (state.status === 'success') {
    return (
      <div role="status" className="rounded-2xl border bg-surface p-8 text-center">
        <h2 className="font-serif text-2xl">Request received</h2>
        {state.reference && <div className="mx-auto mt-4 max-w-xs rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 p-4"><p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Reference</p><p className="mt-1 font-mono text-xl font-bold text-primary">{state.reference}</p></div>}
        <p className="mt-4 text-muted-foreground">A coordinator will check availability and update you here. This is a request, not a confirmed allocation.</p>
        <Link href="/portal/requests" className="mt-6 inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">See my requests</Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5 rounded-2xl border bg-surface p-5 sm:p-8" noValidate>
      {isOrganisation ? (
        <Field label="Type of organisation" name="organization_type" error={e.organization_type}>
          <select id="organization_type" name="organization_type" className={inputClass} defaultValue="community_group">
            <option value="school">School</option><option value="community_group">Community group</option><option value="farmer_coop">Farmer cooperative</option><option value="ngo">NGO / CSO</option><option value="government">Government body</option>
          </select>
        </Field>
      ) : <input type="hidden" name="organization_type" value="individual" />}
      <p className="text-sm font-medium text-muted-foreground">What you need</p>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="I am requesting" name="request_type" error={e.request_type}><select id="request_type" name="request_type" className={inputClass} defaultValue="seedlings"><option value="seedlings">Seedlings</option><option value="seeds">Seeds</option></select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantity" name="requested_quantity" error={e.requested_quantity}><input id="requested_quantity" name="requested_quantity" type="number" min={1} step={1} required className={inputClass} aria-invalid={!!e.requested_quantity} /></Field>
          <Field label="Unit" name="unit" error={e.unit}><select id="unit" name="unit" className={inputClass} defaultValue="seedlings"><option value="seedlings">seedlings</option><option value="seeds">seeds</option><option value="kg">kg of seed</option></select></Field>
        </div>
      </div>
      <Field label="Species you prefer (optional)" name="species_preference" error={e.species_preference} hint="e.g. Mpingo, Mango, Neem. Separate with commas. MRI will confirm availability."><input id="species_preference" name="species_preference" className={inputClass} /></Field>
      <Field label="What will you do with them?" name="intended_use" error={e.intended_use}><textarea id="intended_use" name="intended_use" rows={3} required className={inputClass} aria-invalid={!!e.intended_use} /></Field>
      <p className="text-sm font-medium text-muted-foreground">Where will you plant?</p>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="County" name="county" error={e.county}>
          <select id="county" name="county" required className={inputClass} defaultValue="" aria-invalid={!!e.county}><option value="" disabled>— Select county —</option>{KENYA_COUNTIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
        </Field>
        <Field label="Ward (optional)" name="ward" error={e.ward}><input id="ward" name="ward" className={inputClass} /></Field>
        <Field label="Land area in acres (optional)" name="land_area_acres" error={e.land_area_acres}><input id="land_area_acres" name="land_area_acres" type="number" min={0.1} step={0.1} className={inputClass} /></Field>
        <Field label="Land ownership (optional)" name="land_tenure" error={e.land_tenure}>
          <select id="land_tenure" name="land_tenure" className={inputClass} defaultValue=""><option value="">— Select —</option><option value="owned">Own land</option><option value="leased">Leased</option><option value="communal">Communal / community</option><option value="government">Government land</option></select>
        </Field>
      </div>
      <Field label="More location details (optional)" name="destination_details" error={e.destination_details} hint="A village, ward or landmark is enough."><input id="destination_details" name="destination_details" className={inputClass} /></Field>
      <Field label="When would you like them? (optional)" name="desired_date" error={e.desired_date}><input id="desired_date" name="desired_date" type="date" className={inputClass} /></Field>
      {state.status === 'error' && <p role="alert" className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">{state.message}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60">{pending ? 'Sending…' : 'Submit request'}</button>
    </form>
  );
}
