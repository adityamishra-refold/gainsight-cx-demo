import { Suspense } from 'react';
import { connection } from 'next/server';
import { getIntegration, recentActivity, recentApiLog, sourceCounts } from '@/lib/queries';
import { MARKETPLACE } from '@/lib/integrations';
import { HUBSPOT_SLUG, ZENDESK_SLUG, refoldConfigured } from '@/lib/refold';
import { ago, num } from '@/lib/format';
import { Card, PageHeader, Pill, Skeleton } from '@/components/ui';
import { HubspotControls } from '@/components/HubspotControls';
import { ZendeskPanel } from '@/components/ZendeskPanel';
import { ProjectSettings } from '@/components/ProjectSettings';
import { ConfigureOnRefold } from '@/components/ConfigureOnRefold';

export const metadata = { title: 'Integrations' };

export default function IntegrationsPage() {
  return (
    <>
      <PageHeader
        title="Integrations"
        subtitle={
          <>
            Bring data from your CRM, help desk and warehouse into Gainsight CX. Integrations are built and run on <strong className="font-medium text-ink">Refold</strong>.
          </>
        }
      />
      <Suspense fallback={<Card><Skeleton rows={12} /></Card>}>
        <Integrations />
      </Suspense>
    </>
  );
}

/** App logo from Refold's logo CDN (the same icons the Connect Portal shows). */
function Logo({ slug, name }: { slug: string; name: string }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-white p-1.5">
      {/* eslint-disable-next-line @next/next/no-img-element -- small static logos from an external CDN */}
      <img src={`https://cobalt-app-logos.s3.ap-south-1.amazonaws.com/${slug}/logo.png`} alt={`${name} logo`} className="h-full w-full object-contain" loading="lazy" />
    </span>
  );
}

async function Integrations() {
  await connection();
  const [zendesk, hubspotCounts, zendeskCounts, hubspotActivity, ticketLog] = await Promise.all([
    getIntegration('zendesk'),
    sourceCounts('hubspot'),
    sourceCounts('zendesk'),
    recentActivity(['hubspot'], 5),
    recentApiLog(8, 'tickets'),
  ]);
  const zStatus = (zendesk?.status as 'connected' | 'disconnected') ?? 'disconnected';
  const zActive = Boolean(zendesk?.sync_active);
  const hubspot = MARKETPLACE[0];
  const zd = MARKETPLACE[1];

  return (
    <div className="space-y-6">
      <Card
        title={
          <span className="flex items-center gap-3">
            <Logo slug={hubspot.slug} name={hubspot.name} />
            <span>
              <span className="block">HubSpot</span>
              <span className="block text-xs font-normal text-muted">CRM · Companies → Customers, Contacts → People</span>
            </span>
          </span>
        }
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <p className="text-sm text-muted">
              Run a historical load of every HubSpot company and contact. Refold applies the approved field mapping (custom properties, date formats, owner lookups), loads
              accounts first and then contacts, linking each contact to its account.
            </p>
            <HubspotControls refoldEnabled={refoldConfigured()} slug={HUBSPOT_SLUG} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-canvas p-3">
              <div className="text-xs text-muted">Customers from HubSpot</div>
              <div className="mt-1 text-xl font-semibold tabular-nums">{num(hubspotCounts.accounts)}</div>
            </div>
            <div className="rounded-lg bg-canvas p-3">
              <div className="text-xs text-muted">People from HubSpot</div>
              <div className="mt-1 text-xl font-semibold tabular-nums">{num(hubspotCounts.contacts)}</div>
            </div>
            <div className="col-span-2 rounded-lg bg-canvas p-3 text-xs text-muted">
              Last record written: <span className="text-ink">{hubspotCounts.last_crm_sync ? ago(hubspotCounts.last_crm_sync) : 'never'}</span>
              {hubspotActivity[0] && (
                <>
                  <br />
                  Last trigger: <span className="text-ink">{String(hubspotActivity[0].title)}</span> · {ago(hubspotActivity[0].created_at)}
                </>
              )}
            </div>
          </div>
        </div>
        <div className="mt-6 border-t border-line pt-5">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="text-sm font-semibold">Load settings</div>
              <div className="text-xs text-muted">Stored in the Refold project &quot;Gainsight CX - HubSpot&quot;</div>
            </div>
            <ConfigureOnRefold app="hubspot" />
          </div>
          <Suspense fallback={<Skeleton rows={6} />}>
            <ProjectSettings app="hubspot" />
          </Suspense>
        </div>
      </Card>

      <Card
        title={
          <span className="flex items-center gap-3">
            <Logo slug={zd.slug} name={zd.name} />
            <span>
              <span className="block">Zendesk</span>
              <span className="block text-xs font-normal text-muted">Support · Tickets → Tickets</span>
            </span>
          </span>
        }
        action={zStatus === 'connected' ? <Pill tone={zActive ? 'green' : 'blue'}>{zActive ? 'Sync active' : 'Connected'}</Pill> : <Pill>Not connected</Pill>}
      >
        <ZendeskPanel
          status={zStatus}
          syncActive={zActive}
          refoldEnabled={refoldConfigured()}
          zendeskSlug={ZENDESK_SLUG}
          workflowReady={!!process.env.REFOLD_ZENDESK_WORKFLOW_ID}
          connectedAgo={zendesk?.connected_at ? ago(zendesk.connected_at) : null}
          activatedAgo={zendesk?.activated_at ? ago(zendesk.activated_at) : null}
          settings={
            <Suspense fallback={<Skeleton rows={6} />}>
              <ProjectSettings app="zendesk" />
            </Suspense>
          }
        />
        {zStatus === 'connected' && (
          <div className="mt-6 border-t border-line pt-5">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-sm font-semibold">Recent ticket writes</div>
              <div className="text-xs text-muted">
                {num(zendeskCounts.tickets)} tickets from Zendesk{zendeskCounts.last_ticket_sync ? ` · last ${ago(zendeskCounts.last_ticket_sync)}` : ''}
              </div>
            </div>
            {ticketLog.length === 0 ? (
              <p className="text-sm text-muted">No ticket writes yet. Once the sync runs, each write shows here.</p>
            ) : (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {ticketLog.map((l) => (
                  <li key={String(l.id)} className="flex items-center justify-between gap-3 px-4 py-2 text-xs">
                    <span className="truncate font-mono">
                      {String(l.method)} {String(l.path)}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Pill tone={Number(l.status) >= 400 ? 'red' : 'green'}>
                        {String(l.status)} {(l.error_code as string) ?? (l.result as string) ?? ''}
                      </Pill>
                      <span className="text-muted">{ago(l.created_at)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      <div>
        <h2 className="mb-3 text-sm font-semibold">More integrations</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {MARKETPLACE.slice(2).map((m) => (
            <div key={m.slug} className="flex items-start gap-3 rounded-xl border border-line bg-white p-4">
              <Logo slug={m.slug} name={m.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium">{m.name}</div>
                  <Pill>{m.category}</Pill>
                </div>
                <p className="mt-1 text-sm text-muted">{m.blurb}</p>
                <button disabled className="mt-3 rounded-md border border-line px-3 py-1 text-xs font-medium text-muted">
                  Available on request
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
