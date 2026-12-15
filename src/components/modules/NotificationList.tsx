'use client';
import Link from 'next/link';
import { CheckCircle2, Circle } from 'lucide-react';
import { markRead } from '@/app/actions/notifications';
import { cn } from '@/lib/utils';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  href: string | null;
  moduleTitle: string;
  actor: string | null;
  when: string;
  read: boolean;
  actioned: boolean;
  priority: 'action' | 'info';
}

export function NotificationList({ items }: { items: NotificationItem[] }) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-surface">
      {items.map((n) => {
        const inner = (
          <div className="flex items-start gap-3 px-4 py-3.5">
            <span className="mt-1 shrink-0" aria-hidden>
              {n.actioned ? <CheckCircle2 size={16} className="text-primary" /> : <Circle size={10} className={cn('mt-1', n.read ? 'text-transparent' : 'fill-red-600 text-red-600')} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn('text-sm', n.read ? 'text-foreground' : 'font-semibold')}>{n.title}</p>
              {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
              <p className="mt-1 text-xs text-muted-foreground">
                {n.moduleTitle}{n.actor ? ` · by ${n.actor}` : ''} · {n.when}
                {n.priority === 'action' && !n.actioned && <span className="ml-2 rounded-full bg-gold px-2 py-0.5 font-medium text-primary-deep">Needs you</span>}
                {n.actioned && <span className="ml-2 font-medium text-primary">Done</span>}
              </p>
            </div>
          </div>
        );
        return (
          <li key={n.id}>
            {n.href ? (
              <Link href={n.href} className="block hover:bg-accent" onClick={() => { if (!n.read) void markRead([n.id]); }}>{inner}</Link>
            ) : inner}
          </li>
        );
      })}
    </ul>
  );
}
