import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { startDm } from '@/app/actions/messages';
import { ago, snippet } from '@/lib/messages';
import { getModule } from '@/lib/modules';
import { inputClass } from '@/components/forms/Field';
import { cn } from '@/lib/utils';

export const instant = false;

type Row = Record<string, unknown>;

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ failed?: string }> }) {
  const sp = await searchParams;
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/login');
  const { data, error } = await sb.rpc('inbox_threads');
  const threads = (data ?? []) as Row[];
  const { data: people } = await sb.rpc('message_people');

  // Names for the other side of each conversation.
  const ids = Array.from(new Set(threads.flatMap((t) => [t.partner_id, t.user_a, t.user_b]).filter((v): v is string => typeof v === 'string' && v !== user.id)));
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: n } = await sb.rpc('person_names', { p_ids: ids });
    for (const p of (n ?? []) as { id: string; name: string }[]) names.set(p.id, p.name);
  }
  const label = (t: Row): { title: string; kind: string } => {
    if (t.kind === 'portal') return { title: names.get(String(t.partner_id)) ?? 'Partner', kind: 'Partner' };
    if (t.kind === 'record') return { title: String(t.record_ref || getModule(String(t.module))?.singular || 'Record'), kind: getModule(String(t.module))?.title ?? 'Record' };
    const other = t.user_a === user.id ? String(t.user_b) : String(t.user_a);
    return { title: names.get(other) ?? 'Colleague', kind: 'Direct' };
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Inbox" description="Direct messages, partner conversations, and the comment threads you have joined." />
      {sp.failed && <p role="alert" className="rounded-lg border border-error/30 bg-white p-3 text-sm text-error">That conversation could not be opened.</p>}
      {error && <p role="alert" className="rounded-lg border border-error/30 bg-white p-3 text-sm text-error">The inbox could not be loaded. If this keeps happening, the messaging database update (migration 0034) may not have been applied.</p>}

      {(people ?? []).length > 0 && (
        <form action={startDm} className="flex flex-wrap items-end gap-3 rounded-xl border bg-surface p-4">
          <label className="min-w-0 flex-1 text-sm font-medium">New message to
            <select name="to" defaultValue="" required className={`${inputClass} mt-1`}>
              <option value="" disabled>Choose a colleague</option>
              {((people ?? []) as { id: string; full_name: string; role: string }[]).map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.role.replace('_', ' ')})</option>)}
            </select>
          </label>
          <button className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Open conversation</button>
        </form>
      )}

      {threads.length === 0 && !error ? (
        <EmptyState title="No conversations yet" body="Start one above, or open any record and use its Thread to talk about it with the team." />
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-surface">
          {threads.map((t) => {
            const l = label(t); const unread = Number(t.unread ?? 0);
            return (
              <li key={String(t.id)}>
                <Link href={`/inbox/${String(t.id)}`} className="flex items-start gap-3 px-4 py-3.5 hover:bg-accent">
                  <span className={cn('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', unread > 0 ? 'bg-red-600' : 'bg-transparent')} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-sm', unread > 0 ? 'font-semibold' : 'font-medium')}>{l.title} <span className="ml-1 text-xs font-normal text-muted-foreground">{l.kind}</span></p>
                    <p className="mt-0.5 truncate text-sm text-muted-foreground">{t.last_sender === user.id ? 'You: ' : ''}{snippet(String(t.last_body ?? ''))}</p>
                  </div>
                  <div className="shrink-0 text-right text-xs text-muted-foreground">
                    <p>{t.last_message_at ? ago(String(t.last_message_at)) : ''}</p>
                    {unread > 0 && <p className="mt-1 rounded-full bg-red-600 px-1.5 py-0.5 font-semibold text-white">{unread} new</p>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
