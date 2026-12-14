import { createClient } from '@/lib/supabase/server';
import { countyLabel, getModule } from '@/lib/modules';
import { MotherTreesList } from '@/components/modules/MotherTreesList';
import { PageHeader } from '@/components/ui/PageHeader';
import { TreeDeciduous, ShieldCheck, Hourglass, AlertTriangle } from 'lucide-react';
import type { KpiItem } from '@/components/ui/KpiBlock';
import type { AttentionItem } from '@/components/ui/AttentionList';
import type { ListRow } from '@/components/modules/ListPage';

const BASE = '/provenance/mother-trees';
const COLS = 'id,reference,species,general_location,county,verification_status,date_recorded,tree_condition,dbh_cm,height_m,total_collections,last_collection_date,collector_name,observation_notes';

export default async function Page() {
  const sb = await createClient();
  const def = getModule('mother-trees');
  const count = (status?: string) => {
    const q = sb.from('mother_trees').select('id', { count: 'exact', head: true });
    return status ? q.eq('verification_status', status) : q;
  };
  const [{ data: role }, list, total, verified, pending, review, oldestPending, oldestReview] = await Promise.all([
    sb.rpc('current_app_role'),
    sb.from('mother_trees').select(COLS).order('created_at', { ascending: false }).limit(100),
    count(), count('verified'), count('pending'), count('requires_review'),
    sb.from('mother_trees').select('id').eq('verification_status', 'pending').order('created_at').limit(1),
    sb.from('mother_trees').select('id').eq('verification_status', 'requires_review').order('created_at').limit(1),
  ]);

  if (list.error) {
    return (
      <div>
        <PageHeader title="Mother Trees" description="Registry of source trees." />
        <div role="alert" className="rounded-xl border border-error/30 bg-error/5 p-4 text-sm">
          <p className="font-medium text-error">These records could not be loaded.</p>
          <p className="mt-1 text-muted-foreground">Your role may not have access to this table, or the database connection is not configured. Message from the database: {list.error.message}</p>
        </div>
      </div>
    );
  }

  const nTotal = total.count ?? 0, nVer = verified.count ?? 0, nPen = pending.count ?? 0, nRev = review.count ?? 0;
  const kpis: KpiItem[] = [
    { label: 'Registered', value: nTotal, icon: TreeDeciduous },
    { label: 'Verified', value: nVer, target: nTotal, status: 'green', icon: ShieldCheck },
    { label: 'Awaiting check', value: nPen, status: nPen ? 'amber' : 'muted', icon: Hourglass },
    { label: 'Needs review', value: nRev, status: nRev ? 'red' : 'muted', icon: AlertTriangle },
  ];
  const href = (id?: string) => (id ? `${BASE}/${id}` : BASE);
  const attention: AttentionItem[] = [
    ...(nRev ? [{ label: `${nRev} mother tree${nRev === 1 ? '' : 's'} flagged for review`, count: nRev, urgency: 'urgent' as const, href: href(oldestReview.data?.[0]?.id) }] : []),
    ...(nPen ? [{ label: `${nPen} mother tree${nPen === 1 ? '' : 's'} awaiting a verification check`, count: nPen, urgency: 'warning' as const, href: href(oldestPending.data?.[0]?.id) }] : []),
  ];

  const canCreate = !!def && def.createRoles.includes(String(role ?? ''));
  return <MotherTreesList rows={((list.data ?? []) as unknown as ListRow[]).map((r): ListRow => ({ ...r, county: countyLabel(r.county) }))} kpis={kpis} attention={attention} canCreate={canCreate} />;
}

export const instant = false;
