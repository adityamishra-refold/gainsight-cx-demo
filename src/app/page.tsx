import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { dashboardStats } from '@/lib/queries';
import { ago, date, money, num } from '@/lib/format';
import { Card, Empty, HealthBadge, PageHeader, SourcePill, Stat, StatusPill, Table, sourceLabel } from '@/components/ui';

export default function HomePage() {
  return (
    <>
      <PageHeader title="Customer Success overview" subtitle="Health, revenue and support across your customer base." />
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-[104px] animate-pulse rounded-xl border border-line bg-white" />
      ))}
    </div>
  );
}

async function Dashboard() {
  await connection();
  const { kpis, health, sources, renewals, tickets, activity } = await dashboardStats();
  const healthTotal = Number(health.healthy) + Number(health.attention) + Number(health.at_risk) + Number(health.unscored) || 1;
  const segs = [
    { key: 'healthy', label: 'Healthy (70+)', color: 'bg-good', value: Number(health.healthy), href: '/accounts?health=healthy' },
    { key: 'attention', label: 'Needs attention (40–69)', color: 'bg-amber-400', value: Number(health.attention), href: '/accounts?health=attention' },
    { key: 'at_risk', label: 'At risk (<40)', color: 'bg-bad', value: Number(health.at_risk), href: '/accounts?health=at_risk' },
    { key: 'unscored', label: 'Not scored', color: 'bg-slate-300', value: Number(health.unscored), href: '/accounts' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <Stat label="Customers" value={num(kpis.accounts)} hint={`${num(kpis.contacts)} people`} />
        <Stat label="Total ARR" value={money(kpis.arr)} hint="Excluding churned" />
        <Stat label="Avg health" value={String(kpis.avg_health ?? '—')} tone={Number(kpis.avg_health) >= 70 ? 'good' : Number(kpis.avg_health) >= 40 ? 'warn' : 'bad'} hint="Out of 100" />
        <Stat label="At-risk customers" value={num(kpis.at_risk)} tone={Number(kpis.at_risk) ? 'bad' : undefined} hint="Health below 40" />
        <Stat label="Open tickets" value={num(kpis.open_tickets)} hint={`${num(kpis.urgent_tickets)} high or urgent`} />
        <Stat label="Renewals · 90 days" value={num(kpis.renewals_90)} hint={`${money(kpis.renewals_90_arr)} ARR up for renewal`} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Customer health" className="xl:col-span-2">
          <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
            {segs.map((s) => (s.value ? <div key={s.key} className={s.color} style={{ width: `${(s.value / healthTotal) * 100}%` }} /> : null))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {segs.map((s) => (
              <Link key={s.key} href={s.href} className="group rounded-lg p-2 -m-2 hover:bg-canvas">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <span className={`h-2 w-2 rounded-full ${s.color}`} />
                  {s.label}
                </div>
                <div className="mt-1 text-xl font-semibold tabular-nums">{num(s.value)}</div>
                <div className="text-xs text-muted">{Math.round((s.value / healthTotal) * 100)}%</div>
              </Link>
            ))}
          </div>
        </Card>

        <Card title="Records by source" action={<Link href="/integrations" className="text-xs font-medium text-brand hover:underline">Integrations</Link>} bodyClassName="p-0">
          <Table head={['Source', 'Customers', 'People', 'Tickets']}>
            {sources.map((s) => (
              <tr key={String(s.source)}>
                <td>
                  <SourcePill source={s.source} />
                </td>
                <td className="tabular-nums">{num(s.accounts)}</td>
                <td className="tabular-nums">{num(s.contacts)}</td>
                <td className="tabular-nums">{num(s.tickets)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Upcoming renewals" action={<Link href="/accounts?sort=renewal" className="text-xs font-medium text-brand hover:underline">View all</Link>} bodyClassName="p-0">
          {renewals.length === 0 ? (
            <Empty title="No upcoming renewals" />
          ) : (
            <ul className="divide-y divide-line">
              {renewals.map((r) => (
                <li key={String(r.id)} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <Link href={`/accounts/${r.id}`} className="block truncate text-sm font-medium text-ink hover:text-brand">
                      {String(r.name)}
                    </Link>
                    <div className="text-xs text-muted">
                      {date(r.renewal_date)} · {money(r.arr)}
                    </div>
                  </div>
                  <HealthBadge score={r.health_score} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Latest tickets" action={<Link href="/tickets" className="text-xs font-medium text-brand hover:underline">View all</Link>} bodyClassName="p-0">
          {tickets.length === 0 ? (
            <Empty title="No tickets yet" />
          ) : (
            <ul className="divide-y divide-line">
              {tickets.map((t) => (
                <li key={String(t.id)} className="px-5 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 truncate text-sm font-medium text-ink">{String(t.subject)}</div>
                    <StatusPill value={t.status} />
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                    {t.account_id ? (
                      <Link href={`/accounts/${t.account_id}`} className="hover:text-brand">
                        {String(t.account_name)}
                      </Link>
                    ) : (
                      'Unlinked'
                    )}
                    <span>·</span>
                    {sourceLabel(t.source)}
                    <span>·</span>
                    {ago(t.opened_at ?? t.created_at)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Integration activity" action={<Link href="/developer#api-log" className="text-xs font-medium text-brand hover:underline">API log</Link>} bodyClassName="p-0">
          {activity.length === 0 ? (
            <Empty title="No activity yet" />
          ) : (
            <ul className="divide-y divide-line">
              {activity.map((a, i) => (
                <li key={i} className="flex items-start gap-3 px-5 py-3">
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      a.kind === 'api' ? (Number(a.status) >= 400 ? 'bg-bad' : 'bg-good') : 'bg-brand'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs text-ink">{String(a.title)}</div>
                    <div className="text-xs text-muted">
                      {a.kind === 'api' ? (a.error_code ? `${a.status} ${a.error_code}` : `${a.status}${a.result ? ` · ${a.result}` : ''}`) : 'Event'} · {ago(a.created_at)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

export const metadata = { title: 'Home' };
