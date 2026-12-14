import Link from 'next/link';
import { Suspense } from 'react';
import { PAGE_SIZE, SORTS, distinctSources, listTicketsUI } from '@/lib/queries';
import { PRIORITIES, TICKET_STATUSES } from '@/lib/models';
import { ago, humanize } from '@/lib/format';
import { Card, Empty, FilterBar, PageHeader, Pagination, Pill, SearchInput, Select, Skeleton, SourcePill, StatusPill, Table, sourceLabel } from '@/components/ui';

export const metadata = { title: 'Tickets' };

type SP = Record<string, string | undefined>;

export default function TicketsPage({ searchParams }: PageProps<'/tickets'>) {
  return (
    <>
      <PageHeader title="Tickets" subtitle="Support tickets from your help desk, linked to customers by requester email." />
      <Card bodyClassName="p-0">
        <Suspense fallback={<Skeleton rows={10} />}>
          <TicketsTable searchParams={searchParams as Promise<SP>} />
        </Suspense>
      </Card>
    </>
  );
}

async function TicketsTable({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [{ rows, total, page }, sources] = await Promise.all([listTicketsUI({ ...sp, page: Number(sp.page) || 1 }), distinctSources('tickets')]);
  return (
    <>
      <FilterBar action="/tickets">
        <SearchInput defaultValue={sp.q} placeholder="Search subject, requester or customer" />
        <Select
          name="status"
          defaultValue={sp.status}
          placeholder="Any status"
          options={[{ value: 'unresolved', label: 'Unresolved' }, ...TICKET_STATUSES.map((s) => ({ value: s, label: humanize(s) }))]}
        />
        <Select name="priority" defaultValue={sp.priority} placeholder="Any priority" options={PRIORITIES.map((s) => ({ value: s, label: humanize(s) }))} />
        <Select name="source" defaultValue={sp.source} placeholder="Any source" options={sources.map((s) => ({ value: s, label: sourceLabel(s) }))} />
        <Select name="sort" defaultValue={sp.sort} placeholder={`Sort: ${SORTS.tickets[0].label}`} options={SORTS.tickets.slice(1).map((o) => ({ value: o.value, label: `Sort: ${o.label}` }))} />
      </FilterBar>
      <Table
        head={['Ticket', 'Customer', 'Status', 'Priority', 'Requester', 'Assignee', 'Product area', 'Source', 'Updated']}
        empty={rows.length === 0 && <Empty title="No tickets match">Connect Zendesk on the Integrations page to start syncing tickets.</Empty>}
      >
        {rows.map((t) => (
          <tr key={String(t.id)} className="hover:bg-canvas/70">
            <td className="max-w-[320px]">
              <Link href={`/tickets/${t.id}`} className="block truncate font-medium text-ink hover:text-brand">
                {String(t.subject)}
              </Link>
              <div className="flex items-center gap-2 text-[11px] text-muted">
                {t.external_id ? <span className="font-mono">#{String(t.external_id)}</span> : null}
                {t.sla_breached_c ? <Pill tone="red">SLA breached</Pill> : null}
              </div>
            </td>
            <td className="max-w-[200px] truncate">
              {t.account_id ? (
                <Link href={`/accounts/${t.account_id}`} className="hover:text-brand">
                  {String(t.account_name)}
                </Link>
              ) : (
                <span className="text-muted">Unlinked</span>
              )}
            </td>
            <td>
              <StatusPill value={t.status} />
            </td>
            <td>
              <StatusPill value={t.priority} />
            </td>
            <td className="max-w-[200px] truncate text-muted">{String(t.requester_email ?? '—')}</td>
            <td className="max-w-[160px] truncate text-muted">{t.assignee_name ? String(t.assignee_name) : t.assignee_email ? String(t.assignee_email) : 'Unassigned'}</td>
            <td className="text-muted">{String(t.product_area_c ?? '—')}</td>
            <td>
              <SourcePill source={t.source} />
            </td>
            <td className="whitespace-nowrap text-muted">{ago(t.updated_at ?? t.created_at)}</td>
          </tr>
        ))}
      </Table>
      <Pagination basePath="/tickets" params={sp} page={page} total={total} pageSize={PAGE_SIZE} />
    </>
  );
}
