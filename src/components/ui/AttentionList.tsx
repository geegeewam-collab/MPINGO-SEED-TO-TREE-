import Link from 'next/link';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ElementType } from 'react';

/**
 * Hifa pattern — "What needs your attention right now?"
 * Shows items that need action, linking straight to the record.
 * Each item has an urgency colour, a short description, and a direct link.
 */

export interface AttentionItem {
  /** Short label: "3 survival checks awaiting review" */
  label: string;
  href: string;
  /** Number of items (shown as a badge). */
  count?: number;
  /** Urgency level controls the left accent colour. */
  urgency?: 'urgent' | 'warning' | 'info';
  icon?: ElementType;
}

const ACCENT = {
  urgent: 'border-l-error',
  warning: 'border-l-gold',
  info: 'border-l-primary',
} as const;

const ICON_COLOUR = {
  urgent: 'text-error',
  warning: 'text-amber-text',
  info: 'text-primary',
} as const;

export function AttentionList({ items, className }: { items: AttentionItem[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <section aria-label="Needs attention" className={cn('space-y-2', className)}>
      <div className="flex items-center gap-2 px-1">
        <AlertCircle size={16} className="text-muted-foreground" />
        <h2 className="text-sm font-semibold text-muted-foreground">Needs attention</h2>
      </div>
      <ul className="space-y-1.5">
        {items.map((item) => {
          const urgency = item.urgency ?? 'info';
          const Icon = item.icon;
          return (
            <li key={item.label}>
              <Link
                href={item.href}
                className={cn(
                  'group flex items-center gap-3 rounded-xl border border-l-[3px] bg-surface px-4 py-3 text-sm transition-colors hover:bg-accent/50',
                  ACCENT[urgency]
                )}
              >
                {Icon && <Icon size={18} className={cn('shrink-0', ICON_COLOUR[urgency])} />}
                <span className="flex-1">{item.label}</span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-primary/10 px-2 text-xs font-semibold text-primary">
                    {item.count}
                  </span>
                )}
                <ArrowRight size={16} className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
