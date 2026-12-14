"use client";
import { useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { KpiBlock, type KpiItem } from '@/components/ui/KpiBlock';
import { SidePanel, type SidePanelTab } from '@/components/ui/SidePanel';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AttentionList, type AttentionItem } from '@/components/ui/AttentionList';

/**
 * ListPage template — Conceptzilla pattern applied to every module's list view.
 *
 * Layout:
 *   KPI block at top  →  optional attention list  →  clean table  →  side panel on row click
 *
 * This is the CLIENT wrapper. The server page fetches the data and passes it
 * through. SidePanel content is built from the `renderPanel` callback.
 */

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface ListCol {
  key: string;
  label: string;
  /** If true, render as a StatusBadge. */
  badge?: boolean;
  /** If true, format as a date string. */
  date?: boolean;
  /** Key of an adjacent column holding the unit suffix. */
  unit?: string;
  /** Right-align the column (for numbers). */
  align?: 'right';
  /** Minimum width hint (Tailwind class like `min-w-[160px]`). */
  minW?: string;
}

export type ListRow = Record<string, unknown> & { id: string | number };

export interface ListPageProps {
  /* Header */
  title: string;
  description?: string;
  /** "New <singular>" button href. Null = no button. */
  createHref?: string;
  createLabel?: string;

  /* KPIs at the top */
  kpis?: KpiItem[];

  /* Attention items (Hifa pattern) */
  attention?: AttentionItem[];

  /* Table */
  columns: ListCol[];
  rows: ListRow[];
  /** If set, the first column links to this path + row id. */
  detailBasePath?: string;
  /** Bottom footnote. */
  footnote?: string;

  /* Side panel */
  renderPanel?: (row: ListRow) => {
    title: string;
    subtitle?: React.ReactNode;
    tabs: SidePanelTab[];
    primaryAction?: { label: string; href?: string; onClick?: () => void };
  };

  className?: string;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatCell(col: ListCol, row: ListRow): React.ReactNode {
  const v = row[col.key];
  if (v === null || v === undefined || v === '') return '—';
  if (col.badge) return <StatusBadge value={String(v)} />;
  if (col.date) {
    const d = new Date(String(v));
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number') {
    const formatted = v.toLocaleString('en-GB');
    return col.unit && row[col.unit] ? `${formatted} ${String(row[col.unit])}` : formatted;
  }
  return String(v);
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function ListPage({
  title,
  description,
  createHref,
  createLabel,
  kpis,
  attention,
  columns,
  rows,
  detailBasePath,
  renderPanel,
  footnote,
  className,
}: ListPageProps) {
  const [selectedRow, setSelectedRow] = useState<ListRow | null>(null);
  const panelData = selectedRow && renderPanel ? renderPanel(selectedRow) : null;

  return (
    <div className={cn('space-y-6', className)}>
      {/* Page header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white drop-shadow-sm sm:text-3xl">{title}</h1>
          {description && <p className="mt-1 text-sm text-white/85">{description}</p>}
        </div>
        {createHref && (
          <Link
            href={createHref}
            className="atmo-actions rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors"
          >
            {createLabel ?? 'New record'}
          </Link>
        )}
      </div>

      {/* KPI block */}
      {kpis && kpis.length > 0 && <KpiBlock items={kpis} />}

      {/* Attention items */}
      {attention && attention.length > 0 && <AttentionList items={attention} />}

      {/* Table */}
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-black/5 bg-surface p-8 text-center">
          <p className="font-medium">No records yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {createHref
              ? 'Nothing has been recorded here yet. Use the button above to add the first one.'
              : 'Nothing has been recorded here, or none of it is visible to your role.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-black/5 bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-sage/30 text-left text-muted-foreground">
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      'whitespace-nowrap px-4 py-3 font-medium',
                      col.align === 'right' && 'text-right',
                      col.minW
                    )}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className={cn(
                    'transition-colors hover:bg-sage/20',
                    renderPanel && 'cursor-pointer',
                    selectedRow?.id === row.id && 'bg-sage/30'
                  )}
                  onClick={renderPanel ? () => setSelectedRow(row) : undefined}
                >
                  {columns.map((col, ci) => (
                    <td
                      key={col.key}
                      className={cn(
                        'whitespace-nowrap px-4 py-3 tabular-nums',
                        col.align === 'right' && 'text-right'
                      )}
                    >
                      {ci === 0 && detailBasePath ? (
                        <Link
                          href={`${detailBasePath}/${row.id}`}
                          className="font-medium text-primary underline-offset-2 hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {formatCell(col, row)}
                        </Link>
                      ) : (
                        formatCell(col, row)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Footnote */}
      {footnote && rows.length > 0 && (
        <p className="text-xs text-muted-foreground">{footnote}</p>
      )}

      {/* Side panel */}
      {panelData && (
        <SidePanel
          open={!!selectedRow}
          onClose={() => setSelectedRow(null)}
          title={panelData.title}
          subtitle={panelData.subtitle}
          tabs={panelData.tabs}
          primaryAction={panelData.primaryAction}
        />
      )}
    </div>
  );
}
