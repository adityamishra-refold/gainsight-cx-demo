'use server';

import { refresh } from 'next/cache';
import { query } from '@/lib/db';
import { zendeskConfig, ZENDESK_STATUSES, type ZendeskConfig } from '@/lib/integrations';
import { MODELS } from '@/lib/models';
import { LINKED_ACCOUNT_ID, createConnectUrl, executeWorkflow, refoldConfigured } from '@/lib/refold';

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
  const payload = { triggered_by: 'gainsight_cx', objects: ['accounts', 'contacts'], requested_at: new Date().toISOString() };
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
export async function createZendeskConnectUrl(): Promise<{ url?: string; error?: string }> {
  if (!refoldConfigured()) {
    if (process.env.ZENDESK_CONNECT_URL) return { url: process.env.ZENDESK_CONNECT_URL };
    return { error: 'Refold is not configured: set REFOLD_API_KEY.' };
  }
  try {
    const url = await createConnectUrl({ app: 'gainsight_cx', requested_integration: 'zendesk' });
    await log('zendesk', 'Opened the Refold connect portal');
    return { url };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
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

export async function saveZendeskSync(input: ZendeskConfig, activate: boolean): Promise<{ ok: boolean; message?: string }> {
  const ticketFields = new Set(MODELS.tickets.fields.filter((f) => !f.readOnly).map((f) => f.name));
  const statuses = (input.statuses ?? []).filter((s) => (ZENDESK_STATUSES as readonly string[]).includes(s));
  if (!statuses.length) return { ok: false, message: 'Pick at least one ticket status to sync.' };
  const mappings = (input.mappings ?? []).filter((m) => ticketFields.has(m.target));
  const config = zendeskConfig({
    statuses,
    min_priority: ['low', 'normal', 'high', 'urgent'].includes(input.min_priority) ? input.min_priority : 'low',
    link_by: input.link_by === 'email_domain' ? 'email_domain' : 'requester_email',
    sync_since: /^\d{4}-\d{2}-\d{2}$/.test(input.sync_since ?? '') ? input.sync_since : null,
    mappings,
  });
  await query(
    `update integrations set config = $1, sync_active = sync_active or $2,
       activated_at = case when $2 and not sync_active then now() else activated_at end, updated_at = now()
     where slug = 'zendesk'`,
    [JSON.stringify(config), activate],
  );
  await log('zendesk', activate ? 'Zendesk ticket sync activated' : 'Zendesk sync settings saved', { statuses, min_priority: config.min_priority });
  refresh();
  return { ok: true };
}
