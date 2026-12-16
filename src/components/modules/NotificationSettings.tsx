"use client";
import { useActionState, useOptimistic, useState, useTransition } from 'react';
import { setRoute, resetRoutes, saveReminderDays, runRemindersNow } from '@/app/actions/notify-admin';
import type { FormState } from '@/app/actions/public';
import { inputClass } from '@/components/forms/Field';

export interface EventRow { type: string; label: string; group: string; defaults: string[] }
const idle: FormState = { status: 'idle' };
const ROLES = ['coordinator', 'verifier'] as const;

function Box({ eventType, role, checked, onChange }: { eventType: string; role: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 cursor-pointer accent-[var(--color-primary)]" aria-label={`${role} receives ${eventType}`} />
  );
}

export function NotificationSettings({ rows, overrides }: { rows: EventRow[]; overrides: Record<string, boolean> }) {
  // key = "type|role": true/false means switched on/off by an administrator; missing means "as designed".
  const [saved, setSaved] = useState(overrides);
  const [optimistic, setOptimistic] = useOptimistic(saved, (cur, next: { key: string; value: boolean }) => ({ ...cur, [next.key]: next.value }));
  const [error, setError] = useState('');
  const [, start] = useTransition();

  const isOn = (r: EventRow, role: string) => optimistic[`${r.type}|${role}`] ?? r.defaults.includes(role);
  const toggle = (r: EventRow, role: string, value: boolean) => {
    setError('');
    start(async () => {
      setOptimistic({ key: `${r.type}|${role}`, value });
      const res = await setRoute(r.type, role, value);
      if (res.status === 'error') setError(res.message ?? 'That could not be saved.');
      else setSaved((s) => ({ ...s, [`${r.type}|${role}`]: value }));
    });
  };

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-lg border border-error/30 bg-white p-3 text-sm text-error">{error}</p>}
      <div className="overflow-x-auto rounded-xl border bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-sage/50 text-left text-muted-foreground"><tr>
            <th scope="col" className="px-4 py-3 font-medium">When this happens</th>
            <th scope="col" className="px-3 py-3 text-center font-medium">Administrator</th>
            <th scope="col" className="px-3 py-3 text-center font-medium">Coordinator</th>
            <th scope="col" className="px-3 py-3 text-center font-medium">Verifier</th>
          </tr></thead>
          <tbody className="divide-y">
            {rows.map((r, i) => {
              const head = i > 0 && r.group !== rows[i - 1].group;
              return (
                <tr key={r.type} className={head ? 'border-t-2 border-border' : ''}>
                  <td className="px-4 py-2.5"><span className="font-medium">{r.group}</span> <span className="text-muted-foreground">{r.label}</span></td>
                  <td className="px-3 py-2.5 text-center"><input type="checkbox" checked disabled className="h-4 w-4 opacity-60" aria-label="The administrator always receives every notification" title="The administrator always receives everything" /></td>
                  {ROLES.map((role) => <td key={role} className="px-3 py-2.5 text-center"><Box eventType={r.type} role={role} checked={isOn(r, role)} onChange={(v) => toggle(r, role, v)} /></td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Changes apply straight away. The administrator always hears everything. Nursery operators and partners are told only about their own nursery or their own requests, so they are not listed here. The person who did the action is not told about their own action.</p>
      <form action={resetRoutes}><button className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-accent">Put everything back to the original settings</button></form>
    </div>
  );
}

export function ReminderSettings({ days }: { days: Record<string, number> }) {
  const [state, action, pending] = useActionState(saveReminderDays, idle);
  const [runState, runAction, running] = useActionState(runRemindersNow, idle);
  const field = (name: string, label: string, hint: string) => (
    <label key={name} className="block text-sm">
      <span className="font-medium">{label}</span>
      <span className="mt-1 flex items-center gap-2"><input name={name} type="number" min={1} max={365} defaultValue={days[name] ?? 1} className={`${inputClass} w-24`} /><span className="text-muted-foreground">days</span></span>
      <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>
    </label>
  );
  return (
    <div className="space-y-4 rounded-xl border bg-surface p-5">
      <form action={action} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {field('germination_report_days', 'Germination not recorded', 'Remind the nursery this long after sowing.')}
          {field('delivery_unconfirmed_days', 'Delivery not confirmed', 'Remind the recipient and coordinators this long after dispatch.')}
          {field('request_waiting_days', 'Request not reviewed', 'Remind coordinators when a request has waited this long.')}
          {field('survival_check_days', 'First survival check due', 'Remind staff this long after planting if nobody has checked.')}
          {field('nudge_days', 'Anything else left alone', 'One nudge when something that needs a person has waited this long.')}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={pending} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">{pending ? 'Saving…' : 'Save timings'}</button>
          {state.status !== 'idle' && <p role={state.status === 'error' ? 'alert' : 'status'} className={state.status === 'error' ? 'text-sm text-error' : 'text-sm font-medium text-success'}>{state.message}</p>}
        </div>
      </form>
      <form action={runAction} className="flex flex-wrap items-center gap-3 border-t pt-4">
        <button disabled={running} className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-60">{running ? 'Checking…' : 'Run reminders now'}</button>
        <p className="text-xs text-muted-foreground">Reminders also run by themselves every morning at 08:00 once the database job is switched on. The same thing is never sent twice within a few days.</p>
        {runState.status !== 'idle' && <p role={runState.status === 'error' ? 'alert' : 'status'} className={runState.status === 'error' ? 'w-full text-sm text-error' : 'w-full text-sm font-medium text-success'}>{runState.message}</p>}
      </form>
    </div>
  );
}
