import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getAccountUI } from '@/lib/queries';
import { MODELS } from '@/lib/models';
import { ago, date, dateTime, humanize, money, num, personName } from '@/lib/format';
import { Card, Empty, FieldGrid, HealthBadge, Pill, Skeleton, SourcePill, StatusPill, Table, healthTone } from '@/components/ui';

export default function AccountPage({ params }: PageProps<'/accounts/[id]'>) {
  return (
    <>
      <Link href="/accounts" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        ← Customers
      </Link>
      <Suspense fallback={<Card><Skeleton rows={8} /></Card>}>
        <Account params={params} />
      </Suspense>
    </>
  );
}

function fmt(type: string, v: unknown) {
  if (v === null || v === undefined || v === '') return '—';
  if (type === 'date') return date(v);
  if (type === 'datetime') return dateTime(v);
  if (type === 'boolean') return v ? 'Yes' : 'No';
  if (type === 'number') return num(v);
  if (type === 'integer') return num(v);
  return String(v);
}

async function Account({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getAccountUI(id);
  if (!data) notFound();
  const { account: a, contacts, tickets, csm } = data;
  const model = MODELS.accounts;
  const custom = model.fields.filter((f) => f.custom);
  const openTickets = tickets.filter((t) => ['new', 'open', 'pending', 'on_hold'].includes(String(t.status))).length;
  const tone = healthTone(a.health_score);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-lg font-semibold text-brand">{String(a.name).slice(0, 1)}</div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[22px] font-semibold tracking-tight">{String(a.name)}</h1>
                <StatusPill value={a.stage} />
                <SourcePill source={a.source} />
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
                {a.domain ? <span>{String(a.domain)}</span> : null}
                {a.industry ? <span>{String(a.industry)}</span> : null}
                {a.billing_city || a.billing_country ? <span>{[a.billing_city, a.billing_state, a.billing_country].filter(Boolean).join(', ')}</span> : null}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
            <div>
              <div className="text-xs text-muted">Health</div>
              <div className={`mt-1 text-2xl font-semibold tabular-nums ${tone === 'good' ? 'text-good' : tone === 'warn' ? 'text-warn' : tone === 'bad' ? 'text-bad' : 'text-muted'}`}>
                {(a.health_score as number) ?? 'NA'}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">ARR</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{money(a.arr)}</div>
            </div>
            <div>
              <div className="text-xs text-muted">Renewal</div>
              <div className="mt-1 text-base font-semibold">{date(a.renewal_date)}</div>
            </div>
            <div>
              <div className="text-xs text-muted">Open tickets</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{openTickets}</div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Account details" className="xl:col-span-2">
          <FieldGrid
            items={[
              { label: 'Account name', api: 'name', value: String(a.name) },
              { label: 'Domain', api: 'domain', value: (a.domain as string) ?? '—' },
              { label: 'Industry', api: 'industry', value: (a.industry as string) ?? '—' },
              { label: 'Employees', api: 'employee_count', value: num(a.employee_count) },
              { label: 'Annual revenue', api: 'annual_revenue', value: money(a.annual_revenue) },
              { label: 'ARR', api: 'arr', value: money(a.arr, false) },
              { label: 'Lifecycle stage', api: 'stage', value: humanize(a.stage) },
              { label: 'Status', api: 'status', value: humanize(a.status) },
              { label: 'Health score', api: 'health_score', value: <HealthBadge score={a.health_score} /> },
              { label: 'CSM', api: 'csm_email', value: csm ? `${csm.name} (${csm.email})` : ((a.csm_email as string) ?? '—') },
              { label: 'Renewal date', api: 'renewal_date', value: date(a.renewal_date) },
              { label: 'Phone', api: 'phone', value: (a.phone as string) ?? '—' },
            ]}
          />
        </Card>
        <Card title="Sync details">
          <FieldGrid
            cols={2}
            items={[
              { label: 'Source', api: 'source', value: <SourcePill source={a.source} /> },
              { label: 'External ID', api: 'external_id', value: <code className="font-mono text-xs">{(a.external_id as string) ?? '—'}</code> },
              { label: 'Last synced', api: 'last_synced_at', value: a.last_synced_at ? `${dateTime(a.last_synced_at)} (${ago(a.last_synced_at)})` : '—' },
              { label: 'Created', value: dateTime(a.created_at) },
              { label: 'Updated', value: `${dateTime(a.updated_at)} (${ago(a.updated_at)})` },
              { label: 'Gainsight CX ID', value: <code className="font-mono text-[11px]">{String(a.id)}</code> },
            ]}
          />
        </Card>
      </div>

      <Card title={<span className="flex items-center gap-2">Custom fields <Pill tone="violet">_c</Pill></span>}>
        <FieldGrid items={custom.map((f) => ({ label: f.label, api: f.name, value: fmt(f.type, a[f.name]) }))} />
      </Card>

      <Card title={`People (${contacts.length})`} bodyClassName="p-0">
        <Table head={['Name', 'Title', 'Role', 'Persona', 'Last NPS', 'Source', 'Last activity']} empty={contacts.length === 0 && <Empty title="No people on this account yet" />}>
          {contacts.map((c) => (
            <tr key={String(c.id)}>
              <td>
                <div className="flex items-center gap-2 font-medium">
                  <Link href={`/contacts/${c.id}`} className="hover:text-brand">
                    {personName(c.first_name, c.last_name, c.email)}
                  </Link>
                  {c.is_primary ? <Pill tone="blue">Primary</Pill> : null}
                </div>
                <div className="text-xs text-muted">{String(c.email ?? '—')}</div>
              </td>
              <td className="text-muted">{String(c.title ?? '—')}</td>
              <td className="text-muted">{humanize(c.role)}</td>
              <td className="text-muted">{String(c.persona_c ?? '—')}</td>
              <td className="tabular-nums text-muted">{String(c.last_nps_response_c ?? '—')}</td>
              <td>
                <SourcePill source={c.source} />
              </td>
              <td className="text-muted">{ago(c.last_activity_at)}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title={`Tickets (${tickets.length})`} bodyClassName="p-0">
        <Table head={['Subject', 'Status', 'Priority', 'Requester', 'Product area', 'Source', 'Opened']} empty={tickets.length === 0 && <Empty title="No tickets for this account" />}>
          {tickets.map((t) => (
            <tr key={String(t.id)}>
              <td className="max-w-[340px]">
                <Link href={`/tickets/${t.id}`} className="block truncate font-medium hover:text-brand">
                  {String(t.subject)}
                </Link>
                {t.external_id ? <div className="font-mono text-[11px] text-muted">#{String(t.external_id)}</div> : null}
              </td>
              <td>
                <StatusPill value={t.status} />
              </td>
              <td>
                <StatusPill value={t.priority} />
              </td>
              <td className="text-muted">{String(t.requester_email ?? '—')}</td>
              <td className="text-muted">{String(t.product_area_c ?? '—')}</td>
              <td>
                <SourcePill source={t.source} />
              </td>
              <td className="whitespace-nowrap text-muted">{ago(t.opened_at ?? t.created_at)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
