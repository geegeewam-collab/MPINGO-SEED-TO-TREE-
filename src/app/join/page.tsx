"use client";
import { useActionState, useEffect } from 'react';
import Link from 'next/link';
import { submitMembership, type FormState } from '@/app/actions/public';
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
          <h1 className="font-serif text-2xl">Application received</h1>
          {reference && (
            <div className="mt-4 rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Your reference number</p>
              <p className="mt-1 font-mono text-xl font-bold text-primary">{reference}</p>
              <p className="mt-2 text-xs text-muted-foreground">We saved it on this device and emailed it to you. Track your application at any time.</p>
            </div>
          )}
          <p className="mt-4 text-muted-foreground">A coordinator will review your details and contact you.</p>
          <div className="mt-6 flex flex-col gap-2">
            <Link href="/track" className="inline-block rounded-lg border border-primary px-5 py-2.5 text-sm font-semibold text-primary hover:bg-accent">Track your application</Link>
            <Link href="/" className="inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Return home</Link>
          </div>
        </div>
      </main>
    </PublicShell>
  );
}

export default function JoinPage() {
  const [state, action, pending] = useActionState(submitMembership, initial);
  const e = state.fieldErrors ?? {};
  if (state.status === 'success') {
    return <SuccessWithRef reference={state.reference} />;
  }
  return (
    <PublicFormShell title="Join the network" intro="Growers, nurseries, researchers and restoration partners can register here. A coordinator reviews every application.">
      <TrackPrompt />
      <form action={action} className="space-y-5" noValidate>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" name="full_name" error={e.full_name}><input id="full_name" name="full_name" required className={inputClass} aria-invalid={!!e.full_name} autoComplete="name" /></Field>
          <Field label="Phone number" name="phone" error={e.phone} hint="Kenyan number: 07XX or +254…">
            <input id="phone" name="phone" type="tel" required placeholder="07XXXXXXXX" className={inputClass} aria-invalid={!!e.phone} autoComplete="tel" />
          </Field>
          <Field label="Email address" name="email" error={e.email}><input id="email" name="email" type="email" required className={inputClass} aria-invalid={!!e.email} autoComplete="email" /></Field>
          <Field label="Organisation (optional)" name="organisation_name" error={e.organisation_name}><input id="organisation_name" name="organisation_name" className={inputClass} /></Field>
          <Field label="I am a" name="applicant_type" error={e.applicant_type}>
            <select id="applicant_type" name="applicant_type" className={inputClass} defaultValue="grower">
              <option value="grower">Individual grower</option><option value="nursery">Nursery operator</option><option value="researcher">Researcher or academic</option>
              <option value="organisation">Conservation organisation</option><option value="student">Student or volunteer</option><option value="other">Other</option>
            </select>
          </Field>
          <Field label="County" name="county" error={e.county}>
            <select id="county" name="county" required className={inputClass} aria-invalid={!!e.county} defaultValue="">
              <option value="" disabled>— Select county —</option>
              {KENYA_COUNTIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </Field>
          <Field label="Ward (optional)" name="ward" error={e.ward}><input id="ward" name="ward" className={inputClass} /></Field>
        </div>
        <Field label="Where you would grow or work (optional)" name="location_details" error={e.location_details}><input id="location_details" name="location_details" className={inputClass} /></Field>
        <Field label="Your experience (optional)" name="experience_notes" error={e.experience_notes}><textarea id="experience_notes" name="experience_notes" rows={3} className={inputClass} /></Field>
        <Field label="What you hope to do (optional)" name="participation_goal" error={e.participation_goal}><textarea id="participation_goal" name="participation_goal" rows={3} className={inputClass} /></Field>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="directory_opt_in" className="mt-1 h-4 w-4" />
          <span>Optional: list my name, organisation and county in the members&apos; directory that other network members can see. My email and phone are never shown there.</span>
        </label>
        <div className="space-y-1.5">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="consent" className="mt-1 h-4 w-4" aria-invalid={!!e.consent} />
            <span>I agree that the network may store and use my details to review this application, and may email me about events, planting sessions, news and anything members should know. I can ask to stop at any time.</span>
          </label>
          {e.consent && <p role="alert" className="text-xs text-error">{e.consent}</p>}
        </div>
        {state.status === 'error' && <p role="alert" className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">{state.message}</p>}
        <button type="submit" disabled={pending} className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground disabled:opacity-60">{pending ? 'Sending…' : 'Submit application'}</button>
      </form>
    </PublicFormShell>
  );
}
