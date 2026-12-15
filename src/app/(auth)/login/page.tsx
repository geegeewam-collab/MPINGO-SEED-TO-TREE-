"use client";
import Link from 'next/link';
import { useActionState } from 'react';
import { signIn } from '@/app/actions/auth';
import { continueWithGoogle } from '@/app/actions/portal';
import { GoogleButton } from '@/components/forms/AuthShell';
import { GoogleNotice } from '@/components/forms/GoogleNotice';
import { Suspense } from 'react';
import type { FormState } from '@/app/actions/public';
import { Field, inputClass } from '@/components/forms/Field';
import { MriLogo } from '@/components/brand/Logo';
import { brand } from '@/lib/brand';
import { JOURNAL_HERO_BG } from '@/lib/atmosphere';

export default function LoginPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, { status: 'idle' });
  return (
    <div className="grid min-h-screen bg-[#EEF5EA] lg:grid-cols-2">
      <aside className="flex flex-col justify-between p-6 text-white sm:p-10 lg:p-14" style={{ background: JOURNAL_HERO_BG }}>
        <Link href="/" className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#A6DC5A] hover:underline">{brand.name}</Link>
        <div className="my-10 max-w-md lg:my-0">
          <div className="hidden rounded-3xl bg-parchment p-6 lg:block"><MriLogo priority className="mx-auto h-auto w-full" /></div>
          <p className="text-[clamp(2rem,6vw,3.25rem)] font-light leading-[1.02] tracking-tight lg:mt-10">Every Mpingo, followed from seed to living tree.</p>
          <p className="mt-4 text-base text-white/75">Sign in to record, review and report the restoration work.</p>
        </div>
        <p className="hidden text-sm text-white/60 lg:block">Restoring Mpingo, growing value</p>
      </aside>
      <main className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <h1 className="text-4xl font-light tracking-tight">Sign in</h1>
          <p className="mt-2 text-sm text-[#46574B]">For staff and partners. You will go to your own workspace after signing in.</p>
          <Suspense fallback={null}><div className="mt-6"><GoogleNotice /></div></Suspense>
          <form action={action} className="mt-8 space-y-5" noValidate>
            <Field label="Email address" name="email"><input id="email" name="email" type="email" required autoComplete="email" className={inputClass} /></Field>
            <Field label="Password" name="password"><input id="password" name="password" type="password" required autoComplete="current-password" className={inputClass} /></Field>
            {state.status === 'error' && <p role="alert" className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">{state.message}</p>}
            <button type="submit" disabled={pending} className="w-full rounded-lg bg-primary-deep px-4 py-3 text-sm font-semibold text-white hover:bg-primary disabled:opacity-60">{pending ? 'Signing in…' : 'Sign in'}</button>
          </form>
          <p className="my-5 text-center text-xs uppercase tracking-wider text-[#46574B]">or</p>
          <GoogleButton action={continueWithGoogle} label="Continue with Google" />
          <div className="mt-6 space-y-2 text-sm text-[#46574B]">
            <p><Link href="/auth/forgot-password" className="font-medium text-primary underline-offset-4 hover:underline">Forgot your password?</Link></p>
            <p>Requesting seed or seedlings? <Link href="/signup" className="font-medium text-primary underline-offset-4 hover:underline">Create a partner account</Link></p>
            <p>Want to be part of the network? <Link href="/join" className="font-medium text-primary underline-offset-4 hover:underline">Join the network</Link></p>
          </div>
        </div>
      </main>
    </div>
  );
}
