'use server';

import { refresh } from 'next/cache';
import { query } from '@/lib/db';
import { HUBSPOT_SLUG, LINKED_ACCOUNT_ID, PROJECT_IDS, ZENDESK_SLUG, createConnectUrl, executeWorkflow, refoldConfigured, saveProjectConfig, setProjectWorkflow, type ProjectKey } from '@/lib/refold';

async function log(kind: string, title: string, detail?: unknown) {
  await query('insert into activity_log (kind, title, detail) values ($1, $2, $3)', [kind, title, detail ? JSON.stringify(detail) : null]);
}

export interface EnrichResult {
  ok: boolean;
  notConfigured?: boolean;
  status?: number;
  executionId?: string;
  message?: string;
}

/**
 * "Enrich from HubSpot": runs the Refold HubSpot main workflow (accounts, then contacts) for the
 * Gainsight_CX linked account. Fire and forget: the page just reports that the run started.
 * Uses the Refold execute API when REFOLD_HUBSPOT_WORKFLOW_ID is set, else a raw HUBSPOT_ENRICH_URL.
 */
export async function triggerHubspotEnrich(): Promise<EnrichResult> {
  const payload = { trigger: 'enrich_button', triggered_by: 'gainsight_cx', objects: ['accounts', 'contacts'], requested_at: new Date().toISOString() };
  const workflowId = process.env.REFOLD_HUBSPOT_WORKFLOW_ID;

  if (workflowId && refoldConfigured()) {
    try {
      const executionId = await executeWorkflow(
        workflowId,
        { projectId: process.env.REFOLD_HUBSPOT_PROJECT_ID || undefined, slug: process.env.REFOLD_HUBSPOT_SLUG || undefined },
        payload,
      );
      await log('hubspot', 'HubSpot historical load triggered', { executionId, linked_account_id: LINKED_ACCOUNT_ID });
      refresh();
      return { ok: true, executionId };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await log('hubspot', 'HubSpot trigger failed', { message });
      refresh();
      return { ok: false, status: (e as { status?: number }).status, message };
    }
  }

  const url = process.env.HUBSPOT_ENRICH_URL;
  if (!url) {
    await log('hubspot', 'Enrich from HubSpot clicked, but no Refold workflow is configured');
    refresh();
    return { ok: false, notConfigured: true };
  }
  let headers: Record<string, string> = { 'content-type': 'application/json' };
  try {
    if (process.env.HUBSPOT_ENRICH_HEADERS) headers = { ...headers, ...JSON.parse(process.env.HUBSPOT_ENRICH_HEADERS) };
  } catch {
    return { ok: false, message: 'HUBSPOT_ENRICH_HEADERS is not valid JSON.' };
  }
  try {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(20_000) });
    const text = await res.text();
    let executionId: string | undefined;
    try {
      const j = JSON.parse(text);
      executionId = j.execution_id ?? j.executionId ?? j.instance_id ?? j.id ?? j.data?.execution_id ?? j.data?.id;
    } catch {
      /* not JSON */
    }
    await log('hubspot', res.ok ? 'HubSpot historical load triggered' : `HubSpot trigger failed (HTTP ${res.status})`, { status: res.status, executionId });
    refresh();
    return res.ok ? { ok: true, status: res.status, executionId } : { ok: false, status: res.status, message: text.slice(0, 300) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await log('hubspot', 'HubSpot trigger failed', { message });
    refresh();
    return { ok: false, message };
  }
}

/** Mints a single-use Refold Connect Portal link (valid 5 minutes) for the Gainsight_CX linked account. */
export async function createConnectPortalUrl(app: 'zendesk' | 'hubspot'): Promise<{ url?: string; error?: string }> {
  const slug = app === 'zendesk' ? ZENDESK_SLUG : HUBSPOT_SLUG;
  if (!refoldConfigured()) {
    if (app === 'zendesk' && process.env.ZENDESK_CONNECT_URL) return { url: process.env.ZENDESK_CONNECT_URL };
    return { error: 'Refold is not configured: set REFOLD_API_KEY.' };
  }
  try {
    const url = await createConnectUrl({ app: 'gainsight_cx', requested_integration: slug }, slug);
    await log(app, `Opened the Refold connect portal for ${app === 'zendesk' ? 'Zendesk' : 'HubSpot'}`);
    return { url };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/** Connect Portal link that opens straight on the integration's Refold project config. */
export async function createProjectPortalUrl(app: ProjectKey): Promise<{ url?: string; error?: string }> {
  const projectId = PROJECT_IDS[app];
  if (!refoldConfigured() || !projectId) return { error: `Set REFOLD_API_KEY and REFOLD_${app.toUpperCase()}_PROJECT_ID first.` };
  try {
    const url = await createConnectUrl({ app: 'gainsight_cx' }, undefined, { project: projectId });
    await log(app, `Opened the ${app === 'zendesk' ? 'Zendesk' : 'HubSpot'} project config on Refold`);
    return { url };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/** Records the connection state the Refold SDK reported for an app (getApp(slug)). */
export async function recordConnection(slug: 'hubspot' | 'zendesk', connected: boolean) {
  if (slug === 'zendesk') return syncZendeskConnection(connected);
  const { rowCount } = await query(
    `insert into integrations (slug, status, connected_at, updated_at) values ($1, $2, case when $2 = 'connected' then now() end, now())
     on conflict (slug) do update set status = excluded.status,
       connected_at = case when excluded.status = 'connected' and integrations.status <> 'connected' then now() else integrations.connected_at end,
       updated_at = now()
     where integrations.status is distinct from excluded.status`,
    [slug, connected ? 'connected' : 'disconnected'],
  );
  if (rowCount) await log(slug, `${slug === 'hubspot' ? 'HubSpot' : slug} ${connected ? 'connected' : 'disconnected'} in Refold`);
}

/** Records the connection state the Refold SDK reported (getApp(slug)). */
export async function syncZendeskConnection(connected: boolean) {
  const { rows } = await query<{ status: string }>(`select status from integrations where slug = 'zendesk'`);
  const current = rows[0]?.status === 'connected';
  if (current === connected) return;
  if (connected) await connectZendesk();
  else await disconnectZendesk();
}

export async function connectZendesk() {
  await query(
    `insert into integrations (slug, status, connected_at, updated_at) values ('zendesk', 'connected', now(), now())
     on conflict (slug) do update set status = 'connected', connected_at = now(), updated_at = now()`,
  );
  await log('zendesk', 'Zendesk connected');
  refresh();
}

export async function disconnectZendesk() {
  await query(`update integrations set status = 'disconnected', sync_active = false, updated_at = now() where slug = 'zendesk'`);
  await log('zendesk', 'Zendesk disconnected');
  refresh();
}

export async function setZendeskSync(active: boolean) {
  await query(`update integrations set sync_active = $1, activated_at = case when $1 then now() else activated_at end, updated_at = now() where slug = 'zendesk'`, [active]);
  await log('zendesk', active ? 'Zendesk ticket sync activated' : 'Zendesk ticket sync paused');
  refresh();
}


const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Saves the integration's settings to its Refold project config (the single source of truth). */
export async function saveIntegrationConfig(app: ProjectKey, changes: Record<string, unknown>): Promise<{ ok: boolean; message: string }> {
  const projectId = PROJECT_IDS[app];
  if (!refoldConfigured() || !projectId) return { ok: false, message: `Set REFOLD_API_KEY and REFOLD_${app.toUpperCase()}_PROJECT_ID to save settings to Refold.` };
  try {
    const saved = await saveProjectConfig(projectId, changes);
    const errors = saved.field_errors ?? [];
    await log(app, `${app === 'zendesk' ? 'Zendesk' : 'HubSpot'} settings saved to Refold`);
    refresh();
    if (errors.length) return { ok: false, message: `Saved, but Refold flagged: ${errors.map((e) => `${e.name}: ${e.error?.message}`).join('; ')}` };
    return { ok: true, message: 'Configuration saved.' };
  } catch (e) {
    return { ok: false, message: errText(e) };
  }
}

/** Activates or pauses the Zendesk ticket-sync workflow for Gainsight_CX in Refold, then records it. */
export async function setZendeskActive(active: boolean): Promise<{ ok: boolean; message: string }> {
  const projectId = PROJECT_IDS.zendesk;
  const workflowId = process.env.REFOLD_ZENDESK_WORKFLOW_ID;
  if (!refoldConfigured() || !projectId) return { ok: false, message: 'Refold is not configured for the Zendesk project.' };
  if (!workflowId) return { ok: false, message: 'The Zendesk sync workflow is not published yet (REFOLD_ZENDESK_WORKFLOW_ID is empty).' };
  try {
    await setProjectWorkflow(projectId, workflowId, active);
    await setZendeskSync(active);
    return { ok: true, message: active ? 'Sync activated. Tickets arrive every minute.' : 'Sync paused.' };
  } catch (e) {
    return { ok: false, message: errText(e) };
  }
}
