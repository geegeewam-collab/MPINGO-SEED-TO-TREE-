import { journey, type BatchRow } from '@/lib/batch-journey';
import { cn } from '@/lib/utils';

const fmtDate = (v: string | null) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null);

export function BatchJourney({ row }: { row: BatchRow }) {
  const items = journey(row);
  return (
    <ol className="rounded-xl border bg-surface p-5" aria-label="Batch journey">
      {items.map((it, i) => (
        <li key={it.key} className="flex gap-3">
          <div className="flex flex-col items-center">
            <span className={cn('mt-0.5 h-3 w-3 shrink-0 rounded-full border-2', it.done ? 'border-primary bg-primary' : it.current ? 'border-primary bg-surface' : 'border-muted-foreground/30 bg-surface')} />
            {i < items.length - 1 && <span className={cn('w-px flex-1', it.done ? 'bg-primary/40' : 'bg-border')} />}
          </div>
          <div className="pb-4 text-sm">
            <p className={cn('font-medium', !it.done && !it.current && 'text-muted-foreground')}>{it.label}{it.current && !it.done ? <span className="ml-2 text-xs font-normal text-primary">next</span> : null}</p>
            {(it.detail || it.when) && <p className="text-muted-foreground">{[it.detail, fmtDate(it.when)].filter(Boolean).join(' · ')}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
