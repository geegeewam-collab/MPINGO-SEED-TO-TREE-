import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/PageHeader';
import { NotificationSettings, ReminderSettings, type EventRow } from '@/components/modules/NotificationSettings';
import { ROUTE, describeEvent } from '@/lib/notify-config';

export const instant = false;

export default async function NotificationSettingsPage() {
  const sb = await createClient();
  const { data: role } = await sb.rpc('current_app_role');
  if (role !== 'admin') redirect('/dashboard');

  const [routes, remind] = await Promise.all([
    sb.from('notification_routes').select('event_type, role, enabled'),
    sb.from('reminder_settings').select('key, days'),
  ]);
  const overrides: Record<string, boolean> = {};
  for (const r of (routes.data ?? []) as { event_type: string; role: string; enabled: boolean }[]) overrides[`${r.event_type}|${r.role}`] = r.enabled;
  const days: Record<string, number> = {};
  for (const r of (remind.data ?? []) as { key: string; days: number }[]) days[r.key] = r.days;

  const rows: EventRow[] = Object.entries(ROUTE).map(([type, defaults]) => ({ type, defaults, ...describeEvent(type) }))
    .sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label));
  const missing = routes.error || remind.error;

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader title="Notification settings" description="Choose who is told when things happen, and how soon reminders go out." />
      {missing && <p role="alert" className="rounded-lg border border-error/30 bg-white p-3 text-sm text-error">These settings could not be loaded. The database update for notification settings (migration 0037) may not have been applied yet.</p>}
      <section aria-labelledby="who" className="space-y-3">
        <h2 id="who" className="text-base font-semibold text-white">Who is told</h2>
        <NotificationSettings rows={rows} overrides={overrides} />
      </section>
      <section aria-labelledby="when" className="space-y-3">
        <h2 id="when" className="text-base font-semibold text-white">Reminders</h2>
        <ReminderSettings days={days} />
      </section>
    </div>
  );
}
