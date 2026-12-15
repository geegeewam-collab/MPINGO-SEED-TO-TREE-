import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { AssignmentRows } from '@/components/modules/AssignPanel';
import { loadAssignments, type AssignmentRow } from '@/lib/assignments';
import { cn } from '@/lib/utils';

export const instant = false;

export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const sp = await searchParams;
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/login');
  const { data: roleData } = await sb.rpc('current_app_role');
  const role = String(roleData ?? '');
  const staff = role === 'admin' || role === 'coordinator';
  const view = staff && sp.view === 'everyone' ? 'everyone' : 'mine';
  const today = new Date().toISOString().slice(0, 10);
  const me = { id: user.id, role };

  const items = view === 'everyone'
    ? await loadAssignments(sb, me, today, { openOnly: true })
    : await loadAssignments(sb, me, today, { assigneeId: user.id, openOnly: true });
  const overdue = items.filter((i) => i.overdue).length;

  // Group by record so each line says what it is about.
  const byRecord = new Map<string, AssignmentRow[]>();
  for (const i of items) byRecord.set(`${i.module}:${i.recordId}`, [...(byRecord.get(`${i.module}:${i.recordId}`) ?? []), i]);

  const tabs = staff ? [{ key: 'mine', label: 'Mine' }, { key: 'everyone', label: 'Everyone' }] : [];
  return (
    <div>
      <PageHeader title="Assignments" description={view === 'everyone' ? 'Everything handed out and not yet done, and who has it.' : 'Work handed to you. It closes itself when the record reaches its goal, or when you mark it done.'} />
      {tabs.length > 0 && (
        <nav aria-label="Assignment views" className="mb-4 flex gap-2">
          {tabs.map((t) => (
            <Link key={t.key} href={`/assignments?view=${t.key}`} aria-current={view === t.key ? 'page' : undefined}
              className={cn('rounded-full px-4 py-1.5 text-sm font-medium', view === t.key ? 'bg-white text-primary-deep' : 'bg-white/15 text-white hover:bg-white/25')}>{t.label}</Link>
          ))}
        </nav>
      )}
      {overdue > 0 && <p role="status" className="mb-4 rounded-lg border border-warning/30 bg-white p-3 text-sm font-medium text-warning">{overdue} {overdue === 1 ? 'is' : 'are'} overdue.</p>}
      {items.length === 0 ? (
        <EmptyState title={view === 'everyone' ? 'Nothing is outstanding' : 'Nothing is assigned to you'} body={staff ? 'Open any record and choose "Assign this to someone" to hand work to a person.' : 'When someone hands you work it will appear here, and you will get a notification.'} />
      ) : (
        <div className="space-y-4">
          {Array.from(byRecord.values()).map((group) => (
            <section key={`${group[0].module}:${group[0].recordId}`} className="rounded-xl border bg-surface p-4">
              <h2 className="mb-3 text-sm font-semibold">
                {group[0].href ? <Link href={group[0].href} className="text-primary hover:underline">{group[0].recordRef || group[0].moduleTitle}</Link> : (group[0].recordRef || group[0].moduleTitle)}
                <span className="ml-2 font-normal text-muted-foreground">{group[0].moduleTitle}</span>
              </h2>
              <AssignmentRows items={group} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
