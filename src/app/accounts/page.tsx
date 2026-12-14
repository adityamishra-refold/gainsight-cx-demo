import Link from 'next/link';
import { Suspense } from 'react';
import { PAGE_SIZE, distinctSources, listAccountsUI } from '@/lib/queries';
import { STAGES } from '@/lib/models';
import { date, humanize, money, num } from '@/lib/format';
import { Card, Empty, FilterBar, HealthBadge, PageHeader, Pagination, SearchInput, Select, Skeleton, SourcePill, StatusPill, Table, sourceLabel } from '@/components/ui';

export const metadata = { title: 'Customers' };

type SP = Record<string, string | undefined>;

export default function AccountsPage({ searchParams }: PageProps<'/accounts'>) {
  return (
    <>
      <PageHeader title="Customers" subtitle="Every account in Gainsight CX, with health, ARR and renewal." />
      <Card bodyClassName="p-0">
        <Suspense fallback={<Skeleton rows={10} />}>
          <AccountsTable searchParams={searchParams as Promise<SP>} />
        </Suspense>
      </Card>
    </>
  );
}

async function AccountsTable({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [{ rows, total, page }, sources] = await Promise.all([listAccountsUI({ ...sp, page: Number(sp.page) || 1 }), distinctSources('accounts')]);

  return (
    <>
      <FilterBar action="/accounts">
        <SearchInput defaultValue={sp.q} placeholder="Search name or domain" />
        <Select name="health" defaultValue={sp.health} placeholder="Any health" options={[{ value: 'healthy', label: 'Healthy (70+)' }, { value: 'attention', label: 'Needs attention' }, { value: 'at_risk', label: 'At risk (<40)' }]} />
        <Select name="stage" defaultValue={sp.stage} placeholder="Any stage" options={STAGES.map((s) => ({ value: s, label: humanize(s) }))} />
        <Select name="tier" defaultValue={sp.tier} placeholder="Any tier" options={['enterprise', 'mid_market', 'smb'].map((s) => ({ value: s, label: humanize(s) }))} />
        <Select name="source" defaultValue={sp.source} placeholder="Any source" options={sources.map((s) => ({ value: s, label: sourceLabel(s) }))} />
        <Select name="sort" defaultValue={sp.sort} placeholder="Recently updated" options={[{ value: 'arr', label: 'Highest ARR' }, { value: 'health', label: 'Lowest health' }, { value: 'renewal', label: 'Soonest renewal' }]} />
      </FilterBar>
      <Table
        head={['Customer', 'Health', 'ARR', 'Stage', 'Tier', 'CSM', 'Renewal', 'Source']}
        empty={rows.length === 0 && <Empty title="No customers match">Try clearing the filters, or run Enrich from HubSpot on the Integrations page.</Empty>}
      >
        {rows.map((a) => (
          <tr key={String(a.id)} className="hover:bg-canvas/70">
            <td className="max-w-[280px]">
              <Link href={`/accounts/${a.id}`} className="block truncate font-medium text-ink hover:text-brand">
                {String(a.name)}
              </Link>
              <div className="truncate text-xs text-muted">{(a.domain as string) ?? (a.industry as string) ?? '—'}</div>
            </td>
            <td>
              <HealthBadge score={a.health_score} />
            </td>
            <td className="tabular-nums">{money(a.arr)}</td>
            <td>
              <StatusPill value={a.stage} />
            </td>
            <td className="text-muted">{humanize(a.customer_tier_c)}</td>
            <td className="max-w-[180px] truncate text-muted">{(a.csm_email as string)?.split('@')[0].replace('.', ' ').replace(/\b\w/g, (c) => c.toUpperCase()) ?? '—'}</td>
            <td className="whitespace-nowrap tabular-nums text-muted">{date(a.renewal_date)}</td>
            <td>
              <SourcePill source={a.source} />
            </td>
          </tr>
        ))}
      </Table>
      <Pagination basePath="/accounts" params={sp} page={page} total={total} pageSize={PAGE_SIZE} />
      <div className="sr-only">{num(total)} customers</div>
    </>
  );
}
