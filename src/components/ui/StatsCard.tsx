import { cn } from '@/lib/utils';
import { ArrowUp, ArrowDown, Minus } from 'lucide-react';
import type { ElementType } from 'react';

/** Impact pattern — one bold number owns the card. */
export interface StatsCardProps {
  label: string;
  value: string | number;
  /** e.g. "+12%" or "−4 this week". Positive = green, negative = amber, neutral = muted. */
  delta?: string;
  deltaDirection?: 'up' | 'down' | 'neutral';
  /** Optional icon to the left of the value. */
  icon?: ElementType;
  /** Accent strip colour. Defaults to leaf green. */
  accent?: 'green' | 'amber' | 'sage';
  /** Make the number extra large (hero stat). */
  hero?: boolean;
  className?: string;
}

const ACCENT = {
  green: 'bg-primary',
  amber: 'bg-gold',
  sage: 'bg-sage',
} as const;

const DELTA_COLOUR = {
  up: 'text-success',
  down: 'text-warning',
  neutral: 'text-muted-foreground',
} as const;

const DeltaIcon = { up: ArrowUp, down: ArrowDown, neutral: Minus } as const;

export function StatsCard({ label, value, delta, deltaDirection = 'neutral', icon: Icon, accent = 'green', hero, className }: StatsCardProps) {
  const Delta = delta ? DeltaIcon[deltaDirection] : null;
  return (
    <div className={cn('relative overflow-hidden rounded-2xl border border-black/5 bg-surface', className)}>
      {/* Accent strip — left edge */}
      <div className={cn('absolute inset-y-0 left-0 w-1', ACCENT[accent])} />
      <div className="p-5 pl-6">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <div className="mt-2 flex items-baseline gap-3">
          {Icon && <Icon size={hero ? 28 : 22} className="shrink-0 text-muted-foreground" />}
          <span className={cn('font-semibold tracking-tight tabular-nums', hero ? 'text-4xl sm:text-5xl' : 'text-2xl sm:text-3xl')}>{typeof value === 'number' ? value.toLocaleString('en-GB') : value}</span>
        </div>
        {delta && (
          <div className={cn('mt-2 flex items-center gap-1 text-xs font-medium', DELTA_COLOUR[deltaDirection])}>
            {Delta && <Delta size={12} />}
            <span>{delta}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Conicorn pattern — three compact numbers at the bottom of a summary card. */
export function StatsRow({ items }: { items: { label: string; value: string | number }[] }) {
  return (
    <div className="flex divide-x border-t border-black/5">
      {items.map((item) => (
        <div key={item.label} className="flex-1 px-4 py-3 text-center">
          <p className="text-lg font-semibold tabular-nums">{typeof item.value === 'number' ? item.value.toLocaleString('en-GB') : item.value}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{item.label}</p>
        </div>
      ))}
    </div>
  );
}
