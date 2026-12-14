import Link from 'next/link';
import { Suspense } from 'react';
import { PAGE_SIZE, SORTS, distinctSources, listContactsUI } from '@/lib/queries';
import { ago, humanize, personName } from '@/lib/format';
import { Card, Empty, FilterBar, PageHeader, Pagination, Pill, SearchInput, Select, Skeleton, SourcePill, Table, sourceLabel } from '@/components/ui';

export const metadata = { title: 'People' };

type SP = Record<string, string | undefined>;

export default function ContactsPage({ searchParams }: PageProps<'/contacts'>) {
  return (
    <>
      <PageHeader title="People" subtitle="Contacts at your customer accounts." />
      <Card bodyClassName="p-0">
        <Suspense fallback={<Skeleton rows={10} />}>
          <ContactsTable searchParams={searchParams as Promise<SP>} />
        </Suspense>
      </Card>
    </>
  );
}

async function ContactsTable({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [{ rows, total, page }, sources] = await Promise.all([listContactsUI({ ...sp, page: Number(sp.page) || 1 }), distinctSources('contacts')]);
  return (
    <>
      <FilterBar action="/contacts">
        <SearchInput defaultValue={sp.q} placeholder="Search name, email or customer" />
        <Select
          name="role"
          defaultValue={sp.role}
          placeholder="Any role"
          options={['champion', 'decision_maker', 'executive_sponsor', 'end_user', 'billing'].map((r) => ({ value: r, label: humanize(r) }))}
        />
        <Select name="source" defaultValue={sp.source} placeholder="Any source" options={sources.map((s) => ({ value: s, label: sourceLabel(s) }))} />
        <Select name="sort" defaultValue={sp.sort} placeholder={`Sort: ${SORTS.contacts[0].label}`} options={SORTS.contacts.slice(1).map((o) => ({ value: o.value, label: `Sort: ${o.label}` }))} />
      </FilterBar>
      <Table head={['Name', 'Customer', 'Title', 'Role', 'Persona', 'Engagement', 'Source', 'Updated']} empty={rows.length === 0 && <Empty title="No people match" />}>
        {rows.map((c) => (
          <tr key={String(c.id)} className="hover:bg-canvas/70">
            <td className="max-w-[260px]">
              <div className="flex items-center gap-2 font-medium">
                <Link href={`/contacts/${c.id}`} className="truncate text-ink hover:text-brand">
                  {personName(c.first_name, c.last_name, c.email)}
                </Link>
                {c.is_primary ? <Pill tone="blue">Primary</Pill> : null}
              </div>
              <div className="truncate text-xs text-muted">{String(c.email ?? '—')}</div>
            </td>
            <td className="max-w-[220px] truncate">
              {c.account_id ? (
                <Link href={`/accounts/${c.account_id}`} className="text-ink hover:text-brand">
                  {String(c.account_name)}
                </Link>
              ) : (
                <span className="text-muted">Unlinked</span>
              )}
            </td>
            <td className="max-w-[200px] truncate text-muted">{String(c.title ?? '—')}</td>
            <td className="text-muted">{humanize(c.role)}</td>
            <td className="text-muted">{String(c.persona_c ?? '—')}</td>
            <td className="tabular-nums text-muted">{String(c.contact_score_c ?? '—')}</td>
            <td>
              <SourcePill source={c.source} />
            </td>
            <td className="whitespace-nowrap text-muted">{ago(c.updated_at)}</td>
          </tr>
        ))}
      </Table>
      <Pagination basePath="/contacts" params={sp} page={page} total={total} pageSize={PAGE_SIZE} />
    </>
  );
}
