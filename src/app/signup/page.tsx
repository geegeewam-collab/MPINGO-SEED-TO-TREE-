"use client";
import Link from 'next/link';
import { useActionState } from 'react';
import { signUpPartner, continueWithGoogle } from '@/app/actions/portal';
import type { FormState } from '@/app/actions/public';
import { Field, inputClass } from '@/components/forms/Field';
import { AuthShell, GoogleButton } from '@/components/forms/AuthShell';
import { AccountFields } from '@/components/forms/AccountFields';

const idle: FormState = { status: 'idle' };

export default function SignUpPage() {
  const [state, action, pending] = useActionState(signUpPartner, idle);
  const e = state.fieldErrors ?? {};
  return (
    <AuthShell headline="Request Mpingo seed and seedlings, and follow every one to a living tree." sub="Create a partner account to make requests, confirm deliveries and see how your trees are doing.">
      <div className="w-full max-w-sm">
        <h1 className="text-4xl font-light tracking-tight">Create your account</h1>
        <p className="mt-2 text-sm text-[#46574B]">For organisations and individuals outside the MRI team.</p>
        {state.status === 'success' ? (
          <p role="status" className="mt-8 rounded-xl border border-success/30 bg-success/10 p-5 text-sm font-medium text-success">{state.message}</p>
        ) : (
          <>
            <div className="mt-6"><GoogleButton action={continueWithGoogle} label="Continue with Google" /></div>
            <p className="my-5 text-center text-xs uppercase tracking-wider text-[#46574B]">or with email</p>
            <form action={action} className="space-y-5" noValidate>
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
              <AccountFields errors={e} />
              <Field label="Email address" name="email" error={e.email}><input id="email" name="email" type="email" required autoComplete="email" className={inputClass} aria-invalid={!!e.email} /></Field>
              <Field label="Password" name="password" error={e.password} hint="At least 10 characters."><input id="password" name="password" type="password" required autoComplete="new-password" className={inputClass} aria-invalid={!!e.password} /></Field>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" className="mt-1" /><span>I agree that MRI may store my details to handle my requests and deliveries.</span></label>
              {e.consent && <p role="alert" className="-mt-3 text-xs text-error">{e.consent}</p>}
              {state.status === 'error' && <p role="alert" className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">{state.message}</p>}
              <button type="submit" disabled={pending} className="w-full rounded-lg bg-primary-deep px-4 py-3 text-sm font-semibold text-white hover:bg-primary disabled:opacity-60">{pending ? 'Creating account…' : 'Create account'}</button>
            </form>
          </>
        )}
        <p className="mt-6 text-sm text-[#46574B]">Already have an account? <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">Sign in</Link></p>
      </div>
    </AuthShell>
  );
}
