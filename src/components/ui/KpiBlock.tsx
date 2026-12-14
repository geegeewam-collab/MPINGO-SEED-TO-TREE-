import { cn } from '@/lib/utils';
import { TreeDeciduous, ShieldCheck, Hourglass, AlertTriangle, Boxes, PackageCheck, Truck, Inbox, ShoppingBasket, ClipboardCheck, CalendarDays, MapPin, CheckCircle2, Scale, Factory } from 'lucide-react';

/**
 * Icons are chosen by NAME. A server page cannot hand a component to a client component (React cannot send it
 * across), so pages pass one of these strings and the icon is looked up here, on the client.
 */
export const KPI_ICONS = { tree: TreeDeciduous, shield: ShieldCheck, hourglass: Hourglass, alert: AlertTriangle, boxes: Boxes, package: PackageCheck, truck: Truck, inbox: Inbox, basket: ShoppingBasket, clipboard: ClipboardCheck, calendar: CalendarDays, pin: MapPin, check: CheckCircle2, scale: Scale, factory: Factory } as const;
export type KpiIcon = keyof typeof KPI_ICONS;

/** Conceptzilla pattern — grouped KPI block at the top of a list page. */

export interface KpiItem {
  label: string;
  value: string | number;
  /** Shown as "of <target>" next to the number when present. */
  target?: string | number;
  /** Status colour dot. */
  status?: 'green' | 'amber' | 'red' | 'muted';
  icon?: KpiIcon;
}

const DOT_COLOUR = {
  green: 'bg-success',
  amber: 'bg-gold',
  red: 'bg-error',
  muted: 'bg-muted-foreground/40',
} as const;

export function KpiBlock({ items, className }: { items: KpiItem[]; className?: string }) {
  return (
    <div className={cn('grid gap-px overflow-hidden rounded-2xl border border-black/5 bg-black/5', className)}
         style={{ gridTemplateColumns: `repeat(${Math.min(items.length, 4)}, minmax(0, 1fr))` }}>
      {items.map((item) => {
        const Icon = item.icon ? KPI_ICONS[item.icon] : undefined;
        return (
          <div key={item.label} className="flex flex-col justify-between bg-surface p-4 sm:p-5">
            <div className="flex items-center gap-2">
              {item.status && <span className={cn('inline-block h-2 w-2 rounded-full', DOT_COLOUR[item.status])} />}
              {Icon && <Icon size={16} className="text-muted-foreground" />}
              <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold tabular-nums">
                {typeof item.value === 'number' ? item.value.toLocaleString('en-GB') : item.value}
              </span>
              {item.target !== undefined && (
                <span className="text-sm text-muted-foreground">
                  of {typeof item.target === 'number' ? item.target.toLocaleString('en-GB') : item.target}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
