"use client";
import { useState, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Conceptzilla pattern — side panel that slides in from the right when a table row is clicked.
 *  Tabs: Info, Notes, Related. One primary action button. */

export interface SidePanelTab {
  id: string;
  label: string;
  content: React.ReactNode;
  /** Badge count shown next to the tab label. */
  badge?: number;
}

interface SidePanelProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Optional subtitle below the title (status, type, etc). */
  subtitle?: React.ReactNode;
  tabs: SidePanelTab[];
  /** Primary action button at the top. */
  primaryAction?: { label: string; href?: string; onClick?: () => void };
  /** Overflow menu items. */
  actions?: { label: string; href?: string; onClick?: () => void; danger?: boolean }[];
  className?: string;
}

export function SidePanel({ open, onClose, title, subtitle, tabs, primaryAction, className }: SidePanelProps) {
  const firstTabId = tabs[0]?.id ?? '';
  const [activeTab, setActiveTab] = useState(firstTabId);

  // Close on Escape
  const handleKey = useCallback((e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }, [onClose]);
  useEffect(() => {
    if (open) document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, handleKey]);

  // Reset tab when panel opens with new content — derived state, not effect
  const resolvedTab = open ? (tabs.find((t) => t.id === activeTab) ?? tabs[0]) : tabs[0];
  const currentTab = resolvedTab;

  return (
    <>
      {/* Backdrop */}
      {open && <div className="fixed inset-0 z-40 bg-primary-deep/20 backdrop-blur-[2px] lg:bg-transparent lg:backdrop-blur-none" onClick={onClose} aria-hidden="true" />}

      {/* Panel */}
      <aside
        aria-label="Record details"
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l bg-surface shadow-2xl transition-transform duration-300 ease-out',
          open ? 'translate-x-0' : 'translate-x-full',
          className
        )}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{title}</h2>
            {subtitle && <div className="mt-1 text-sm text-muted-foreground">{subtitle}</div>}
          </div>
          <div className="flex items-center gap-2">
            {primaryAction && (
              primaryAction.href
                ? <a href={primaryAction.href} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">{primaryAction.label}</a>
                : <button onClick={primaryAction.onClick} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">{primaryAction.label}</button>
            )}
            <button onClick={onClose} className="rounded-md p-2 text-muted-foreground hover:bg-accent" aria-label="Close panel">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Tabs */}
        {tabs.length > 1 && (
          <div className="flex border-b px-5" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'relative px-4 py-3 text-sm font-medium transition-colors',
                  activeTab === tab.id
                    ? 'text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.label}
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="ml-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary/10 px-1.5 text-xs font-medium text-primary">
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5" role="tabpanel" aria-labelledby={currentTab?.id}>
          {currentTab?.content}
        </div>
      </aside>
    </>
  );
}

/** Icon-labelled key/value pair for the Info tab (Conceptzilla pattern). */
export function InfoRow({ icon: Icon, label, value }: { icon?: React.ElementType; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      {Icon && <Icon size={16} className="mt-0.5 shrink-0 text-muted-foreground" />}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-sm">{value ?? '—'}</p>
      </div>
    </div>
  );
}
