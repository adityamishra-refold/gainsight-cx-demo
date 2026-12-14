import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getContactUI } from '@/lib/queries';
import { ago, personName } from '@/lib/format';
import { Card, Empty, Pill, Skeleton, SourcePill, StatusPill, Table } from '@/components/ui';
import { RecordFields } from '@/components/RecordDetail';

export default function ContactPage({ params }: PageProps<'/contacts/[id]'>) {
  return (
    <>
      <Link href="/contacts" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        ← People
      </Link>
      <Suspense fallback={<Card><Skeleton rows={8} /></Card>}>
        <Contact params={params} />
      </Suspense>
    </>
  );
}

async function Contact({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getContactUI(id);
  if (!data) notFound();
  const { contact: c, account, tickets } = data;
  const name = personName(c.first_name, c.last_name, c.email);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-lg font-semibold text-brand">{name.slice(0, 1)}</div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-semibold tracking-tight">{name}</h1>
              {c.is_primary ? <Pill tone="blue">Primary</Pill> : null}
              <StatusPill value={c.status} />
              <SourcePill source={c.source} />
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
              {c.title ? <span>{String(c.title)}</span> : null}
              {c.email ? <span>{String(c.email)}</span> : null}
              {account ? (
                <Link href={`/accounts/${account.id}`} className="text-brand hover:underline">
                  {String(account.name)}
                </Link>
              ) : (
                <span>No account linked</span>
              )}
            </div>
          </div>
        </div>
      </section>

      <RecordFields
        object="contacts"
        row={c}
        overrides={{
          email: c.email ? <a href={`mailto:${c.email}`} className="text-brand hover:underline">{String(c.email)}</a> : '—',
          linkedin_url: c.linkedin_url ? <a href={String(c.linkedin_url)} target="_blank" rel="noreferrer" className="text-brand hover:underline">Profile</a> : '—',
        }}
      />

      <Card title={`Tickets (${tickets.length})`} bodyClassName="p-0">
        <Table head={['Subject', 'Status', 'Priority', 'Product area', 'Source', 'Opened']} empty={tickets.length === 0 && <Empty title="No tickets from this person" />}>
          {tickets.map((t) => (
            <tr key={String(t.id)} className="hover:bg-canvas/70">
              <td className="max-w-[340px]">
                <Link href={`/tickets/${t.id}`} className="block truncate font-medium hover:text-brand">
                  {String(t.subject)}
                </Link>
                {t.external_id ? <div className="font-mono text-[11px] text-muted">#{String(t.external_id)}</div> : null}
              </td>
              <td><StatusPill value={t.status} /></td>
              <td><StatusPill value={t.priority} /></td>
              <td className="text-muted">{String(t.product_area_c ?? '—')}</td>
              <td><SourcePill source={t.source} /></td>
              <td className="whitespace-nowrap text-muted">{ago(t.opened_at ?? t.created_at)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
