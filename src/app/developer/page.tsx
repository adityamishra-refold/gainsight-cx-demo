import { Suspense } from 'react';
import { headers } from 'next/headers';
import { recentApiLog } from '@/lib/queries';
import { MODELS, OBJECT_NAMES } from '@/lib/models';
import { ago } from '@/lib/format';
import { Card, PageHeader, Pill, Skeleton, Table } from '@/components/ui';
import { SecretField } from '@/components/SecretField';

export const metadata = { title: 'Developer API' };

export default function DeveloperPage() {
  return (
    <>
      <PageHeader
        title="Developer API"
        subtitle="REST API for accounts, contacts, tickets and users. This is what the Refold Gainsight CX connector is built on."
        actions={
          <a href="/openapi.json?download=1" className="rounded-lg bg-ink px-3.5 py-2 text-sm font-semibold text-white hover:bg-ink/90">
            Download OpenAPI spec
          </a>
        }
      />
      <Suspense fallback={<Card><Skeleton rows={10} /></Card>}>
        <Developer />
      </Suspense>
    </>
  );
}

const ENDPOINTS: [string, string, string][] = [
  ['GET', '/api/v1/me', 'Test the connection'],
  ['GET', '/api/v1/{object}', 'List, paginated. ?q, ?updated_since, ?page, ?limit (≤200), ?sort, field filters'],
  ['POST', '/api/v1/{object}', 'Create'],
  ['GET', '/api/v1/{object}/{id}', 'Get by Gainsight CX id'],
  ['PATCH', '/api/v1/{object}/{id}', 'Partial update'],
  ['DELETE', '/api/v1/{object}/{id}', 'Delete'],
  ['PUT', '/api/v1/{object}/external/{external_id}', 'Idempotent upsert by source-system id (X-Upsert-Result header)'],
  ['POST', '/api/v1/{object}/bulk', 'Bulk upsert up to 1,000 records, per-record results'],
  ['GET', '/api/v1/integrations/{slug}', 'Integration settings chosen in the app (e.g. Zendesk sync filters)'],
  ['GET', '/openapi.json', 'OpenAPI 3 spec (no key needed)'],
];

const METHOD_TONE: Record<string, string> = { GET: 'blue', POST: 'green', PUT: 'amber', PATCH: 'violet', DELETE: 'red' };

async function Developer() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  const base = `${proto}://${host}`;
  const log = await recentApiLog(30);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Connection">
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="mb-1 text-xs text-muted">Base URL</dt>
              <dd>
                <code className="rounded-md border border-line bg-canvas px-3 py-1.5 font-mono text-xs">{base}</code>
              </dd>
            </div>
            <div>
              <dt className="mb-1 text-xs text-muted">
                API key · send as header <code className="font-mono text-ink">X-API-Key</code>
              </dt>
              <dd>{process.env.GSCX_API_KEY ? <SecretField value={process.env.GSCX_API_KEY} /> : <span className="text-bad">GSCX_API_KEY is not set</span>}</dd>
            </div>
            <div>
              <dt className="mb-1 text-xs text-muted">Try it</dt>
              <dd>
                <pre className="overflow-x-auto rounded-md bg-nav p-3 font-mono text-[11px] leading-relaxed text-slate-200">{`curl ${base}/api/v1/accounts?limit=5 \\
  -H "X-API-Key: $GSCX_API_KEY"`}</pre>
              </dd>
            </div>
          </dl>
        </Card>
        <Card title="Conventions">
          <ul className="list-disc space-y-2 pl-4 text-sm text-muted">
            <li>
              Custom fields end in <code className="font-mono text-ink">_c</code>. Dates are <code className="font-mono text-ink">YYYY-MM-DD</code>, timestamps ISO 8601.
            </li>
            <li>
              Every synced object carries <code className="font-mono text-ink">external_id</code> (its id in the source system) and <code className="font-mono text-ink">source</code>.
              Upserts on <code className="font-mono text-ink">external_id</code> never create duplicates.
            </li>
            <li>
              Contacts and tickets can reference accounts by <code className="font-mono text-ink">account_external_id</code>; a ticket with no ids is linked by requester email.
            </li>
            <li>
              Errors are <code className="font-mono text-ink">{`{ error: { code, message, details } }`}</code>. 422 codes include <code className="font-mono text-ink">missing_required_field</code>,{' '}
              <code className="font-mono text-ink">reference_not_found</code> and <code className="font-mono text-ink">user_mapping_missing</code>.
            </li>
          </ul>
        </Card>
      </div>

      <Card title="Endpoints" bodyClassName="p-0">
        <Table head={['Method', 'Path', 'Description']}>
          {ENDPOINTS.map(([m, p, d]) => (
            <tr key={m + p}>
              <td className="w-20">
                <Pill tone={METHOD_TONE[m]}>{m}</Pill>
              </td>
              <td>
                <code className="font-mono text-xs">{p}</code>
              </td>
              <td className="text-muted">{d}</td>
            </tr>
          ))}
        </Table>
        <div className="border-t border-line px-5 py-3 text-xs text-muted">
          <code className="font-mono">{'{object}'}</code> = {OBJECT_NAMES.join(', ')}
        </div>
      </Card>

      <Card title="Data model">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {OBJECT_NAMES.map((n) => {
            const m = MODELS[n];
            return (
              <div key={n} className="overflow-hidden rounded-lg border border-line">
                <div className="flex items-center justify-between bg-canvas px-4 py-2.5">
                  <code className="font-mono text-sm font-semibold">{n}</code>
                  <span className="text-xs text-muted">{m.fields.length} fields</span>
                </div>
                <table className="w-full text-xs">
                  <tbody className="divide-y divide-line">
                    {m.fields.map((f) => (
                      <tr key={f.name}>
                        <td className="px-4 py-1.5">
                          <code className={`font-mono ${f.custom ? 'text-violet-700' : 'text-ink'}`}>{f.name}</code>
                          {f.required && <span className="ml-1 text-bad">*</span>}
                        </td>
                        <td className="px-2 py-1.5 font-mono text-muted">{f.type}</td>
                        <td className="px-4 py-1.5 text-muted">
                          {f.custom && <Pill tone="violet" className="mr-1.5">custom</Pill>}
                          {f.readOnly && <Pill className="mr-1.5">read-only</Pill>}
                          {f.enum ? f.enum.join(' | ') : f.label}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </Card>

      <Card title={<span id="api-log">API log</span>} action={<span className="text-xs text-muted">Last 30 calls</span>} bodyClassName="p-0">
        <Table head={['Time', 'Request', 'Status', 'Result', 'Records', 'Duration']}>
          {log.map((l) => (
            <tr key={String(l.id)}>
              <td className="whitespace-nowrap text-muted">{ago(l.created_at)}</td>
              <td className="max-w-[440px] truncate font-mono text-xs">
                <Pill tone={METHOD_TONE[String(l.method)]} className="mr-2">
                  {String(l.method)}
                </Pill>
                {String(l.path)}
              </td>
              <td>
                <Pill tone={Number(l.status) >= 400 ? 'red' : 'green'}>{String(l.status)}</Pill>
              </td>
              <td className="max-w-[260px] truncate text-xs text-muted">{(l.error_code as string) ?? (l.result as string) ?? '—'}</td>
              <td className="tabular-nums text-muted">{(l.records as number) ?? '—'}</td>
              <td className="tabular-nums text-muted">{String(l.duration_ms)} ms</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
