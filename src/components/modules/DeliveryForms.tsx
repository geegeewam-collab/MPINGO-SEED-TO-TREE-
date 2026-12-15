"use client";
import { useActionState } from 'react';
import { recordDispatch, confirmDelivery } from '@/app/actions/deliveries';
import type { FormState } from '@/app/actions/public';
import { inputClass } from '@/components/forms/Field';

const idle: FormState = { status: 'idle' };
function Result({ state }: { state: FormState }) {
  if (state.status === 'success') return <p role="status" className="text-sm font-medium text-success">{state.message}</p>;
  if (state.status === 'error') return <p role="alert" className="text-sm text-error">{state.message}</p>;
  return null;
}

export function DispatchForm({ distributionId, remaining }: { distributionId: string; remaining: number }) {
  const [state, action, pending] = useActionState(recordDispatch, idle);
  return (
    <form action={action} className="space-y-2 rounded-lg border border-dashed p-4">
      <input type="hidden" name="distribution_id" value={distributionId} />
      <label htmlFor="dispatch-qty" className="text-sm font-medium">Record a dispatch</label>
      <p className="text-xs text-muted-foreground">{remaining.toLocaleString('en-GB')} seedlings still to send. You can send them in several deliveries.</p>
      <div className="flex flex-wrap gap-2">
        <input id="dispatch-qty" name="quantity" type="number" min={1} max={remaining} defaultValue={remaining} inputMode="numeric" className={`${inputClass} w-40`} />
        <button type="submit" disabled={pending} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">Dispatch and deduct stock</button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function ConfirmDeliveryForm({ deliveryId, distributionId, dispatched }: { deliveryId: string; distributionId: string; dispatched: number }) {
  const [state, action, pending] = useActionState(confirmDelivery, idle);
  return (
    <form action={action} className="mt-2 space-y-2">
      <input type="hidden" name="delivery_id" value={deliveryId} /><input type="hidden" name="distribution_id" value={distributionId} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-muted-foreground">Seedlings that arrived
          <input name="quantity_received" type="number" min={0} max={dispatched} defaultValue={dispatched} inputMode="numeric" className={`${inputClass} mt-1 w-32`} />
        </label>
        <label className="min-w-40 flex-1 text-xs text-muted-foreground">Note (needed if different)
          <input name="note" type="text" maxLength={500} className={`${inputClass} mt-1`} />
        </label>
        <button type="submit" disabled={pending} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">Confirm received</button>
      </div>
      <Result state={state} />
    </form>
  );
}
