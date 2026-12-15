'use client';

import { useActionState } from 'react';
import { publicConfirmDelivery } from '@/app/actions/delivery-confirm';
import type { FormState } from '@/app/actions/public';

const idle: FormState = { status: 'idle' };

export function ConfirmForm({ token, dispatched }: { token: string; dispatched: number }) {
  const [state, action, pending] = useActionState(publicConfirmDelivery, idle);

  if (state.status === 'success') {
    return (
      <div className="mt-6 rounded-xl bg-primary/10 p-5 text-center">
        <p className="font-serif text-lg font-medium text-primary-deep">
          {state.message}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          This page now shows your receipt.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="mt-5 space-y-5">
      <input type="hidden" name="token" value={token} />

      {/* Quantity received */}
      <div>
        <label htmlFor="qty" className="block text-sm font-medium">
          Seedlings received
        </label>
        <input
          id="qty"
          name="quantity_received"
          type="number"
          min={0}
          placeholder={String(dispatched)}
          required
          className="mt-1 block w-full rounded-lg border bg-background px-3 py-2.5 text-base
                     focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <p className="mt-1 text-xs text-muted-foreground">
          {dispatched.toLocaleString('en-GB')} were dispatched — enter how many actually arrived
        </p>
      </div>

      {/* Note (optional) */}
      <div>
        <label htmlFor="note" className="block text-sm font-medium">
          Note <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <textarea
          id="note"
          name="note"
          rows={3}
          maxLength={500}
          placeholder="If fewer arrived, say what happened"
          className="mt-1 block w-full rounded-lg border bg-background px-3 py-2.5 text-base
                     focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      {state.status === 'error' && (
        <p className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white
                   transition hover:brightness-110 disabled:opacity-50"
      >
        {pending ? 'Confirming…' : 'Confirm delivery'}
      </button>
    </form>
  );
}
