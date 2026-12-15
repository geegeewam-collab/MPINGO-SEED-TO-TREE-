"use client";
import { useActionState, useState, useTransition } from 'react';
import { assignRecord, completeAssignment, cancelAssignment, type Person } from '@/app/actions/assignments';
import type { FormState } from '@/app/actions/public';
import { inputClass } from '@/components/forms/Field';

const idle: FormState = { status: 'idle' };
const btn = 'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60';
const small = 'rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-accent disabled:opacity-60';

export interface AssignmentView {
  id: string; instruction: string; assigneeName: string; assignedByName: string | null; due: string | null; overdue: boolean;
  untilLabel: string | null; canFinish: boolean; canWithdraw: boolean;
}

export function AssignmentRows({ items }: { items: AssignmentView[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<FormState>(idle);
  const run = (fn: (id: string) => Promise<FormState>, id: string) => start(async () => setMsg(await fn(id)));
  return (
    <div className="space-y-3">
      <ul className="divide-y rounded-lg border">
        {items.map((a) => (
          <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 p-3">
            <div className="min-w-0 text-sm">
              <p className="font-medium">{a.instruction}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                For {a.assigneeName}{a.assignedByName ? ` · from ${a.assignedByName}` : ''}
                {a.due ? <> · due <span className={a.overdue ? 'font-medium text-error' : ''}>{a.due}{a.overdue ? ' (overdue)' : ''}</span></> : ''}
                {a.untilLabel ? ` · closes itself when the record is ${a.untilLabel}` : ''}
              </p>
            </div>
            <div className="flex gap-2">
              {a.canFinish && <button type="button" disabled={pending} onClick={() => run(completeAssignment, a.id)} className={small}>Mark done</button>}
              {a.canWithdraw && <button type="button" disabled={pending} onClick={() => run(cancelAssignment, a.id)} className={small}>Withdraw</button>}
            </div>
          </li>
        ))}
      </ul>
      {msg.status === 'error' && <p role="alert" className="text-sm text-error">{msg.message}</p>}
      {msg.status === 'success' && <p role="status" className="text-sm font-medium text-success">{msg.message}</p>}
    </div>
  );
}

export function AssignForm({ slug, recordId, people, statuses }: { slug: string; recordId: string; people: Person[]; statuses: { to: string; label: string }[] }) {
  const [state, action, pending] = useActionState(assignRecord, idle);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="slug" value={slug} /><input type="hidden" name="record_id" value={recordId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Who is it for
          <select name="assignee" defaultValue="" aria-invalid={!!e.assignee} className={`${inputClass} mt-1`}>
            <option value="" disabled>Choose a person</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email} ({p.role.replace('_', ' ')})</option>)}
          </select>
          {e.assignee && <span role="alert" className="mt-1 block text-xs font-normal text-error">{e.assignee}</span>}
        </label>
        <label className="text-sm font-medium">Due (optional)
          <input name="due_on" type="date" className={`${inputClass} mt-1`} />
          {e.due_on && <span role="alert" className="mt-1 block text-xs font-normal text-error">{e.due_on}</span>}
        </label>
      </div>
      <label className="block text-sm font-medium">What needs doing
        <textarea name="instruction" rows={2} aria-invalid={!!e.instruction} className={`${inputClass} mt-1`} placeholder="For example: check the quantity with the recipient before approving" />
        {e.instruction && <span role="alert" className="mt-1 block text-xs font-normal text-error">{e.instruction}</span>}
      </label>
      {statuses.length > 0 && (
        <label className="block text-sm font-medium">Close it automatically when the record becomes (optional)
          <select name="target_status" defaultValue="" className={`${inputClass} mt-1`}>
            <option value="">Only when someone marks it done</option>
            {statuses.map((s) => <option key={s.to} value={s.to}>{s.to.replace(/_/g, ' ')}</option>)}
          </select>
        </label>
      )}
      <button type="submit" disabled={pending} className={btn}>{pending ? 'Assigning…' : 'Assign'}</button>
      {state.status === 'error' && <p role="alert" className="text-sm text-error">{state.message}</p>}
      {state.status === 'success' && <p role="status" className="text-sm font-medium text-success">{state.message}</p>}
    </form>
  );
}
