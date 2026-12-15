import { cn } from '@/lib/utils';

const GOOD = ['verified', 'approved', 'active', 'received', 'published', 'accepted', 'completed', 'ready', 'growing', 'exhausted'];
const WARN = ['submitted', 'pending', 'draft', 'requires_correction', 'in_review', 'under_review', 'dispatched', 'allocated', 'sowing', 'germinating'];
const BAD = ['rejected', 'suspended', 'cancelled', 'failed'];

const LABEL: Record<string, string> = { sowing: 'sown' };

export function StatusBadge({ value }: { value: string }) {
  const tone = GOOD.includes(value) ? 'bg-success/10 text-success'
    : WARN.includes(value) ? 'bg-warning/15 text-warning'
    : BAD.includes(value) ? 'bg-error/10 text-error'
    : 'bg-muted text-muted-foreground';
  return <span className={cn('inline-block rounded-full px-2.5 py-0.5 text-xs font-medium capitalize', tone)}>{(LABEL[value] ?? value).replace(/_/g, ' ')}</span>;
}
