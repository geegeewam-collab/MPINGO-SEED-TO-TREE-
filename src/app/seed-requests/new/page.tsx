"use client";
import { useActionState, useEffect } from 'react';
import Link from 'next/link';
import { submitSeedRequest, type FormState } from '@/app/actions/public';
import { Field, PublicFormShell, inputClass } from '@/components/forms/Field';
import { KENYA_COUNTIES } from '@/lib/modules';
import { PublicShell } from '@/components/layout/PublicChrome';
import { TrackPrompt } from '@/components/forms/TrackPrompt';
import { saveRef } from '@/lib/saved-refs';

const initial: FormState = { status: 'idle' };

function SuccessWithRef({ reference }: { reference?: string }) {
  useEffect(() => { if (reference) saveRef(reference); }, [reference]);
  return (
    <PublicShell mobileBar={false}>
      <main className="flex justify-center px-4 py-16">
        <div role="status" className="w-full max-w-md rounded-2xl border bg-surface p-10 text-center">
          <h1 className="font-serif text-2xl">Request received</h1>
          {reference && (
            <div className="mt-4 rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Your reference number</p>
              <p className="mt-1 font-mono text-xl font-bold text-primary">{reference}</p>
              <p className="mt-2 text-xs text-muted-foreground">Save this — you can track your request at any time</p>
            </div>
          )}
          <p className="mt-4 text-muted-foreground">A coordinator will check availability and contact you. This is a request, not a confirmed allocation.</p>
          <div className="mt-6 flex flex-col gap-2">
            <Link href="/track" className="inline-block rounded-lg border border-primary px-5 py-2.5 text-sm font-semibold text-primary hover:bg-accent">Track your request</Link>
            <Link href="/" className="inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Return home</Link>
          </div>
        </div>
      </main>
    </PublicShell>
  );
}

export default function NewSeedRequestPage() {
  const [state, action, pending] = useActionState(submitSeedRequest, initial);
  const e = state.fieldErrors ?? {};
  if (state.status === 'success') {
    return <SuccessWithRef reference={state.reference} />;
  }
  return (
    <PublicFormShell title="Request seed or seedlings" intro="Tell us what you would like to grow and where. Requests are reviewed against available, verified supply.">
      <TrackPrompt />
      <form action={action} className="space-y-5" noValidate>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

        {/* Section 1: About you */}
        <p className="text-sm font-medium text-muted-foreground">About you</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Your name" name="requester_name" error={e.requester_name}><input id="requester_name" name="requester_name" required className={inputClass} aria-invalid={!!e.requester_name} autoComplete="name" /></Field>
          <Field label="Phone number" name="phone" error={e.phone} hint="Kenyan number: 07XX or +254…">
            <input id="phone" name="phone" type="tel" required placeholder="07XXXXXXXX" className={inputClass} aria-invalid={!!e.phone} autoComplete="tel" />
          </Field>
          <Field label="Email address" name="email" error={e.email}><input id="email" name="email" type="email" required className={inputClass} aria-invalid={!!e.email} autoComplete="email" /></Field>
          <Field label="I am a" name="organization_type" error={e.organization_type}>
            <select id="organization_type" name="organization_type" className={inputClass} defaultValue="individual">
              <option value="individual">Individual</option>
              <option value="school">School</option>
              <option value="community_group">Community group</option>
              <option value="farmer_coop">Farmer cooperative</option>
              <option value="ngo">NGO / CSO</option>
              <option value="government">Government body</option>
            </select>
          </Field>
          <Field label="Organisation name (optional)" name="organisation_name" error={e.organisation_name}><input id="organisation_name" name="organisation_name" className={inputClass} /></Field>
        </div>

        {/* Section 2: What you need */}
        <p className="mt-2 text-sm font-medium text-muted-foreground">What you need</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="I am requesting" name="request_type" error={e.request_type}>
            <select id="request_type" name="request_type" className={inputClass} defaultValue="seedlings"><option value="seedlings">Seedlings</option><option value="seeds">Seeds</option></select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Quantity" name="requested_quantity" error={e.requested_quantity}><input id="requested_quantity" name="requested_quantity" type="number" min={1} step={1} required className={inputClass} aria-invalid={!!e.requested_quantity} /></Field>
            <Field label="Unit" name="unit" error={e.unit}>
              <select id="unit" name="unit" className={inputClass} defaultValue="seedlings"><option value="seedlings">seedlings</option><option value="seeds">seeds</option><option value="kg">kg of seed</option></select>
            </Field>
          </div>
        </div>
        <Field label="Species you prefer (optional)" name="species_preference" error={e.species_preference} hint="e.g. Mpingo, Mango, Neem — separate with commas. MRI will confirm availability.">
          <input id="species_preference" name="species_preference" className={inputClass} placeholder="Mpingo, Mango, Neem" />
        </Field>
        <Field label="What will you do with them?" name="intended_use" error={e.intended_use}><textarea id="intended_use" name="intended_use" rows={3} required className={inputClass} aria-invalid={!!e.intended_use} /></Field>

        {/* Section 3: Land & location */}
        <p className="mt-2 text-sm font-medium text-muted-foreground">Where will you plant?</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="County" name="county" error={e.county}>
            <select id="county" name="county" required className={inputClass} aria-invalid={!!e.county} defaultValue="">
              <option value="" disabled>— Select county —</option>
              {KENYA_COUNTIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </Field>
          <Field label="Ward (optional)" name="ward" error={e.ward}><input id="ward" name="ward" className={inputClass} /></Field>
          <Field label="Land area in acres (optional)" name="land_area_acres" error={e.land_area_acres}><input id="land_area_acres" name="land_area_acres" type="number" min={0.1} step={0.1} className={inputClass} /></Field>
          <Field label="Land ownership (optional)" name="land_tenure" error={e.land_tenure}>
            <select id="land_tenure" name="land_tenure" className={inputClass} defaultValue="">
              <option value="">— Select —</option>
              <option value="owned">Own land</option>
              <option value="leased">Leased</option>
              <option value="communal">Communal / community</option>
              <option value="government">Government land</option>
            </select>
          </Field>
        </div>
        <Field label="More location details (optional)" name="destination_details" error={e.destination_details} hint="A village, ward or landmark is enough."><input id="destination_details" name="destination_details" className={inputClass} /></Field>
        <Field label="When would you like them? (optional)" name="desired_date" error={e.desired_date}><input id="desired_date" name="desired_date" type="date" className={inputClass} /></Field>

        {state.status === 'error' && <p role="alert" className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">{state.message}</p>}
        <button type="submit" disabled={pending} className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground disabled:opacity-60">{pending ? 'Sending…' : 'Submit request'}</button>
      </form>
    </PublicFormShell>
  );
}
