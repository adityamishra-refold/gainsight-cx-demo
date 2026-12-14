import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getTicketUI } from '@/lib/queries';
import { ago, personName } from '@/lib/format';
import { Card, Pill, Skeleton, SourcePill, StatusPill } from '@/components/ui';
import { RecordFields } from '@/components/RecordDetail';

export default function TicketPage({ params }: PageProps<'/tickets/[id]'>) {
  return (
    <>
      <Link href="/tickets" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        ← Tickets
      </Link>
      <Suspense fallback={<Card><Skeleton rows={8} /></Card>}>
        <Ticket params={params} />
      </Suspense>
    </>
  );
}

async function Ticket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getTicketUI(id);
  if (!data) notFound();
  const { ticket: t, account, contact, assignee } = data;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {t.external_id ? <span className="font-mono">#{String(t.external_id)}</span> : null}
          <SourcePill source={t.source} />
          <span>Opened {ago(t.opened_at ?? t.created_at)}</span>
        </div>
        <h1 className="mt-1 text-[22px] font-semibold tracking-tight">{String(t.subject)}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusPill value={t.status} />
          <StatusPill value={t.priority} />
          {t.sla_breached_c ? <Pill tone="red">SLA breached</Pill> : null}
          <span className="text-sm text-muted">
            {account ? (
              <>
                Customer:{' '}
                <Link href={`/accounts/${account.id}`} className="text-brand hover:underline">{String(account.name)}</Link>
              </>
            ) : (
              'No account linked'
            )}
          </span>
        </div>
        {t.description ? <p className="mt-4 whitespace-pre-wrap text-sm text-ink/90">{String(t.description)}</p> : null}
      </section>

      <RecordFields
        object="tickets"
        row={t}
        overrides={{
          requester_email: contact ? (
            <Link href={`/contacts/${contact.id}`} className="text-brand hover:underline">
              {personName(contact.first_name, contact.last_name, contact.email)} ({String(t.requester_email ?? contact.email)})
            </Link>
          ) : (
            String(t.requester_email ?? '—')
          ),
          assignee_email: t.assignee_email ? (assignee ? `${assignee.name} (${assignee.email})` : `${t.assignee_email} (not a Gainsight CX user)`) : '—',
          description: t.description ? 'Shown above' : '—',
        }}
      />
    </div>
  );
}
