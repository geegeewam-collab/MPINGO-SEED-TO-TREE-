"use client";
import { useActionState } from 'react';
import { completeSetup } from '@/app/actions/portal';
import type { FormState } from '@/app/actions/public';
import { AccountFields } from '@/components/forms/AccountFields';

export function SetupForm({ name, notice }: { name: string; notice?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(completeSetup, { status: 'idle' });
  return (
    <form action={action} className="mt-8 space-y-5" noValidate>
      {notice && <p role="alert" className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">{notice}</p>}
      <AccountFields errors={state.fieldErrors ?? {}} defaults={{ name }} />
      {state.status === 'error' && <p role="alert" className="rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">{state.message}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-lg bg-primary-deep px-4 py-3 text-sm font-semibold text-white hover:bg-primary disabled:opacity-60">{pending ? 'Saving…' : 'Open my portal'}</button>
    </form>
  );
}
