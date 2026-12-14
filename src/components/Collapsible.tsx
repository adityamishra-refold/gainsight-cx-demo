'use client';

import { useId, useState, type ReactNode } from 'react';
import { cx } from './ui';

/** A section that starts collapsed and expands when its header is clicked. */
export function Collapsible({ title, subtitle, actions, defaultOpen = false, children }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className="rounded-xl border border-line">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id} className="group flex min-w-0 flex-1 items-center gap-3 text-left">
          <svg viewBox="0 0 24 24" className={cx('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-90')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M9 6l6 6-6 6" />
          </svg>
          <span className="min-w-0">
            <span className="block text-sm font-semibold group-hover:text-brand">{title}</span>
            {subtitle && <span className="block text-xs text-muted">{subtitle}</span>}
          </span>
        </button>
        {actions}
      </div>
      {/* Kept mounted while collapsed so unsaved edits survive a toggle. */}
      <div id={id} hidden={!open} className="border-t border-line p-4">
        {children}
      </div>
    </div>
  );
}
