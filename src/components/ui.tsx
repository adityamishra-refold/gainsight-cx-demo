import Link from 'next/link';
import type { ReactNode } from 'react';
import { humanize, num } from '@/lib/format';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, action, children, className, bodyClassName }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cx('rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]', className)}>
      {(title || action) && (
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          {action}
        </header>
      )}
      <div className={cx('p-5', bodyClassName)}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'good' | 'warn' | 'bad' }) {
  return (
    <div className="rounded-xl border border-line bg-white px-5 py-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}</div>
      <div
        className={cx(
          'mt-2 text-[26px] font-semibold tabular-nums leading-none',
          tone === 'good' && 'text-good',
          tone === 'warn' && 'text-warn',
          tone === 'bad' && 'text-bad',
          !tone && 'text-ink',
        )}
      >
        {value}
      </div>
      {hint && <div className="mt-2 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function healthTone(score: unknown): 'good' | 'warn' | 'bad' | 'none' {
  if (score === null || score === undefined) return 'none';
  const s = Number(score);
  return s >= 70 ? 'good' : s >= 40 ? 'warn' : 'bad';
}

export function HealthBadge({ score }: { score: unknown }) {
  const tone = healthTone(score);
  const cls = {
    good: 'bg-good-soft text-good ring-good/20',
    warn: 'bg-warn-soft text-warn ring-warn/25',
    bad: 'bg-bad-soft text-bad ring-bad/20',
    none: 'bg-slate-100 text-muted ring-slate-200',
  }[tone];
  return (
    <span className={cx('inline-flex min-w-[42px] items-center justify-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset', cls)}>
      <span className={cx('h-1.5 w-1.5 rounded-full', tone === 'good' && 'bg-good', tone === 'warn' && 'bg-warn', tone === 'bad' && 'bg-bad', tone === 'none' && 'bg-slate-300')} />
      {score === null || score === undefined ? 'NA' : String(score)}
    </span>
  );
}

const PILL_TONES: Record<string, string> = {
  gray: 'bg-slate-100 text-slate-600 ring-slate-200',
  blue: 'bg-brand-soft text-brand ring-brand/20',
  green: 'bg-good-soft text-good ring-good/20',
  amber: 'bg-warn-soft text-warn ring-warn/25',
  red: 'bg-bad-soft text-bad ring-bad/20',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200',
  teal: 'bg-teal-50 text-teal-700 ring-teal-200',
};

export function Pill({ children, tone = 'gray', className }: { children: ReactNode; tone?: keyof typeof PILL_TONES | string; className?: string }) {
  return (
    <span className={cx('inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset', PILL_TONES[tone] ?? PILL_TONES.gray, className)}>
      {children}
    </span>
  );
}

const SOURCE_TONES: Record<string, string> = { hubspot: 'orange', zendesk: 'teal', gainsight_cx: 'blue', api: 'violet', salesforce: 'blue' };
const SOURCE_LABELS: Record<string, string> = { hubspot: 'HubSpot', zendesk: 'Zendesk', gainsight_cx: 'Gainsight CX', api: 'API', salesforce: 'Salesforce' };

export function sourceLabel(s: unknown) {
  return SOURCE_LABELS[String(s)] ?? humanize(s);
}

export function SourcePill({ source }: { source: unknown }) {
  return <Pill tone={SOURCE_TONES[String(source)] ?? 'gray'}>{sourceLabel(source)}</Pill>;
}

const STATUS_TONES: Record<string, string> = {
  new: 'blue', open: 'red', pending: 'amber', on_hold: 'gray', solved: 'green', closed: 'gray',
  active: 'green', inactive: 'gray', churned: 'red',
  new_customer: 'blue', onboarding: 'violet', adopting: 'teal', expanding: 'green', at_risk: 'red',
  low: 'gray', normal: 'blue', high: 'amber', urgent: 'red',
};

export function StatusPill({ value }: { value: unknown }) {
  if (!value) return <span className="text-muted">—</span>;
  return <Pill tone={STATUS_TONES[String(value)] ?? 'gray'}>{humanize(value)}</Pill>;
}

export function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-line bg-canvas/60">
            {head.map((h, i) => (
              <th key={i} className="whitespace-nowrap px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted first:pl-5">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line [&_td]:px-4 [&_td]:py-3 [&_td:first-child]:pl-5">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-14 text-center">
      <div className="text-sm font-medium text-ink">{title}</div>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Pagination({ basePath, params, page, total, pageSize }: { basePath: string; params: Record<string, string | undefined>; page: number; total: number; pageSize: number }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== 'page') sp.set(k, v);
    if (p > 1) sp.set('page', String(p));
    const s = sp.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-muted">
      <span className="tabular-nums">
        {num(from)}–{num(to)} of {num(total)}
      </span>
      <div className="flex items-center gap-2">
        <PageLink href={href(page - 1)} disabled={page <= 1}>
          Previous
        </PageLink>
        <span className="tabular-nums">
          Page {num(page)} of {num(pages)}
        </span>
        <PageLink href={href(page + 1)} disabled={page >= pages}>
          Next
        </PageLink>
      </div>
    </div>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: ReactNode }) {
  if (disabled) return <span className="rounded-md border border-line px-3 py-1.5 text-slate-300">{children}</span>;
  return (
    <Link href={href} className="rounded-md border border-line bg-white px-3 py-1.5 text-ink hover:bg-canvas">
      {children}
    </Link>
  );
}

export function FilterBar({ action, children }: { action: string; children: ReactNode }) {
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
      {children}
      <button className="rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-ink/90">Apply</button>
      <Link href={action} className="px-2 py-1.5 text-sm text-muted hover:text-ink">
        Clear
      </Link>
    </form>
  );
}

export function SearchInput({ name = 'q', defaultValue, placeholder }: { name?: string; defaultValue?: string; placeholder: string }) {
  return (
    <input
      name={name}
      defaultValue={defaultValue}
      placeholder={placeholder}
      className="w-64 rounded-md border border-line bg-white px-3 py-1.5 text-sm outline-none placeholder:text-slate-400 focus:border-brand focus:ring-2 focus:ring-brand/15"
    />
  );
}

export function Select({ name, defaultValue, options, placeholder }: { name: string; defaultValue?: string; options: { value: string; label: string }[]; placeholder: string }) {
  return (
    <select
      name={name}
      defaultValue={defaultValue ?? ''}
      className="rounded-md border border-line bg-white px-2.5 py-1.5 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="animate-pulse space-y-3 p-5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-4 rounded bg-slate-100" style={{ width: `${90 - (i % 3) * 15}%` }} />
      ))}
    </div>
  );
}

export function FieldGrid({ items, cols = 3 }: { items: { label: string; api?: string; value: ReactNode }[]; cols?: 2 | 3 }) {
  return (
    <dl className={cx('grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2', cols === 3 && 'lg:grid-cols-3')}>
      {items.map((it) => (
        <div key={it.label} className="min-w-0">
          <dt className="flex items-baseline gap-1.5 text-xs text-muted">
            {it.label}
            {it.api && <code className="font-mono text-[10px] text-slate-400">{it.api}</code>}
          </dt>
          <dd className="mt-0.5 truncate text-sm text-ink">{it.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
