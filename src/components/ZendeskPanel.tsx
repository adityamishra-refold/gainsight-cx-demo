'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { connectZendesk, createZendeskConnectUrl, disconnectZendesk, saveZendeskSync, setZendeskSync, syncZendeskConnection } from '@/app/actions';
import { ZENDESK_STATUSES, type FieldMapping, type ZendeskConfig } from '@/lib/integrations';
import { Modal } from './Modal';
import { cx } from './ui';
import { isAppConnected, useRefold } from './useRefold';

interface Props {
  status: 'connected' | 'disconnected';
  syncActive: boolean;
  config: ZendeskConfig;
  /** REFOLD_API_KEY is set: connect through the Refold SDK and Connect Portal. */
  refoldEnabled: boolean;
  zendeskSlug: string;
  /** Refold workflow to enable/disable for the Gainsight_CX linked account on activate/pause. */
  workflowId: string | null;
  connectedAgo: string | null;
  activatedAgo: string | null;
  ticketFields: { name: string; label: string; custom: boolean }[];
}

const STATUS_LABELS: Record<string, string> = { new: 'New', open: 'Open', pending: 'Pending', hold: 'On-hold', solved: 'Solved', closed: 'Closed' };
const POLL_MS = 4000;
const POLL_FOR_MS = 5 * 60_000;

export function ZendeskPanel({ status, syncActive, config, refoldEnabled, zendeskSlug, workflowId, connectedAgo, activatedAgo, ticketFields }: Props) {
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState<ZendeskConfig>(config);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [rehearsal, setRehearsal] = useState(false);
  const [account, setAccount] = useState<string | null>(null);
  const { client, error: refoldError } = useRefold(refoldEnabled);
  const pollUntil = useRef(0);

  const dirty = JSON.stringify(draft) !== JSON.stringify(config);
  const fail = (e: unknown) => setMessage({ tone: 'bad', text: e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e) });

  /** Asks Refold whether Zendesk is connected for the Gainsight_CX linked account, and records it. */
  const check = useCallback(async () => {
    if (!client) return null;
    const app = await client.sdk.getApp(zendeskSlug);
    const connected = isAppConnected(app);
    const first = app.connected_accounts?.find((a) => a.status !== 'expired');
    setAccount(first?.identifier ? String(first.identifier) : null);
    if (connected !== (status === 'connected')) await syncZendeskConnection(connected);
    return connected;
  }, [client, zendeskSlug, status]);

  // Verify the stored state against Refold when the SDK is ready.
  useEffect(() => {
    if (!client) return;
    let live = true;
    client.sdk.getApp(zendeskSlug).then(
      async (app) => {
        if (!live) return;
        const first = app.connected_accounts?.find((a) => a.status !== 'expired');
        setAccount(first?.identifier ? String(first.identifier) : null);
        const connected = isAppConnected(app);
        if (connected !== (status === 'connected')) await syncZendeskConnection(connected);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [client, zendeskSlug, status]);

  // After the portal opens, poll Refold until the connection shows up.
  useEffect(() => {
    if (!waiting || !client) return;
    const id = setInterval(async () => {
      if (Date.now() > pollUntil.current) {
        setWaiting(false);
        return;
      }
      try {
        if (await check()) setWaiting(false);
      } catch {
        /* keep polling */
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [waiting, client, check]);

  const openPortal = () => {
    setMessage(null);
    // Open the tab inside the click so the browser doesn't block it, then point it at the portal.
    const tab = window.open('about:blank', '_blank');
    start(async () => {
      const r = await createZendeskConnectUrl();
      if (r.url) {
        if (tab) tab.location.href = r.url;
        else window.location.href = r.url;
        pollUntil.current = Date.now() + POLL_FOR_MS;
        setWaiting(true);
      } else {
        tab?.close();
        if (!refoldEnabled) setRehearsal(true);
        else setMessage({ tone: 'bad', text: r.error ?? 'Could not open the Refold connect portal.' });
      }
    });
  };

  const setWorkflow = async (enabled: boolean) => {
    if (!client || !workflowId) return;
    const cfg = await client.sdk.config({ slug: zendeskSlug });
    if (cfg.config_id) {
      await client.sdk.toggleConfigWorkflow({ slug: zendeskSlug, config_id: cfg.config_id, workflow_id: workflowId, enabled });
    } else {
      await client.sdk.updateConfig({ slug: zendeskSlug, fields: {}, workflows: [{ id: workflowId, enabled, fields: {} }] });
    }
  };

  const save = (activate: boolean) =>
    start(async () => {
      try {
        if (activate) await setWorkflow(true);
        const r = await saveZendeskSync(draft, activate);
        setMessage(r.ok ? { tone: 'good', text: activate ? 'Your Zendesk sync is active.' : 'Settings saved.' } : { tone: 'bad', text: r.message ?? 'Could not save.' });
      } catch (e) {
        fail(e);
      }
    });

  const pause = () =>
    start(async () => {
      try {
        await setWorkflow(false);
        await setZendeskSync(false);
      } catch (e) {
        fail(e);
      }
    });

  const disconnect = () =>
    start(async () => {
      try {
        if (client) await client.sdk.disconnect(zendeskSlug);
        await disconnectZendesk();
        setAccount(null);
      } catch (e) {
        fail(e);
      }
    });

  const setMapping = (i: number, patch: Partial<FieldMapping>) => setDraft((d) => ({ ...d, mappings: d.mappings.map((m, k) => (k === i ? { ...m, ...patch } : m)) }));

  const refoldNote = refoldEnabled ? (
    <span className="text-xs text-muted">
      {refoldError ? <span className="text-bad">Refold SDK: {refoldError}</span> : client ? 'Refold SDK connected · linked account ' + client.linkedAccountId : 'Connecting to Refold…'}
    </span>
  ) : null;

  if (status !== 'connected') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-line bg-canvas/60 p-5">
          <div>
            <div className="text-sm font-medium">Connect your Zendesk account</div>
            <p className="mt-0.5 text-sm text-muted">
              {waiting
                ? 'Finish connecting in the Refold tab that just opened. This page updates by itself once Zendesk is connected.'
                : 'Opens the secure Refold connect portal. Credentials are stored by Refold, never in Gainsight CX.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {waiting && (
              <>
                <span className="flex items-center gap-2 text-xs text-muted">
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-brand border-t-transparent" />
                  Waiting for Zendesk…
                </span>
                <button onClick={() => start(async () => void (await check().catch(fail)))} className="rounded-md border border-line bg-white px-3 py-1.5 text-xs font-medium hover:bg-canvas">
                  Check now
                </button>
              </>
            )}
            <button onClick={openPortal} disabled={pending} className="rounded-lg bg-[#03363d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0b4a52] disabled:opacity-60">
              {waiting ? 'Reopen portal' : pending ? 'Opening…' : 'Connect Zendesk'}
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between">
          {refoldNote}
          {message && <span className="text-sm text-bad">{message.text}</span>}
        </div>
        <Modal open={rehearsal} onClose={() => setRehearsal(false)} title="Connect Zendesk">
          <div className="space-y-4 text-sm">
            <p className="text-muted">
              Refold isn’t configured, so there is no connect portal to open. Set <code className="font-mono text-ink">REFOLD_API_KEY</code> to connect for real.
            </p>
            <div className="flex justify-end">
              <button
                onClick={() => start(async () => { await connectZendesk(); setRehearsal(false); })}
                disabled={pending}
                className="rounded-lg border border-line px-4 py-2 font-medium hover:bg-canvas disabled:opacity-60"
              >
                Mark as connected (rehearsal)
              </button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div
        className={cx(
          'flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm',
          syncActive ? 'bg-good-soft text-good ring-1 ring-inset ring-good/20' : 'bg-canvas text-muted ring-1 ring-inset ring-line',
        )}
      >
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            {syncActive && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-good opacity-60" />}
            <span className={cx('relative inline-flex h-2.5 w-2.5 rounded-full', syncActive ? 'bg-good' : 'bg-slate-400')} />
          </span>
          {syncActive ? (
            <span>
              <strong className="font-semibold">Your Zendesk sync is active.</strong> New and updated tickets arrive every minute{activatedAgo ? ` · activated ${activatedAgo}` : ''}.
            </span>
          ) : (
            <span>
              Zendesk is connected{account ? ` as ${account}` : ''}{connectedAgo ? ` · ${connectedAgo}` : ''}. Choose what to sync, then activate.
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {syncActive && (
            <button onClick={pause} disabled={pending} className="rounded-md border border-good/30 bg-white px-3 py-1 text-xs font-medium text-good hover:bg-good-soft">
              Pause sync
            </button>
          )}
          <button onClick={disconnect} disabled={pending} className="rounded-md px-2 py-1 text-xs font-medium text-muted hover:text-bad">
            Disconnect
          </button>
        </div>
      </div>

      <div>
        <div className="mb-3">
          <div className="text-sm font-semibold">Sync tickets</div>
          <div className="text-xs text-muted">Zendesk → Gainsight CX · every 1 minute · delta sync on updated_at</div>
        </div>
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-line p-4 md:grid-cols-3">
          <div>
            <label className="text-xs font-medium text-muted">Ticket statuses to sync</label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ZENDESK_STATUSES.map((s) => {
                const on = draft.statuses.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, statuses: on ? d.statuses.filter((x) => x !== s) : [...d.statuses, s] }))}
                    className={cx('rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset', on ? 'bg-brand-soft text-brand ring-brand/30' : 'bg-white text-muted ring-line hover:text-ink')}
                  >
                    {STATUS_LABELS[s]}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-muted" htmlFor="zd-priority">
              Minimum priority
            </label>
            <select
              id="zd-priority"
              value={draft.min_priority}
              onChange={(e) => setDraft((d) => ({ ...d, min_priority: e.target.value as ZendeskConfig['min_priority'] }))}
              className="mt-2 w-full rounded-md border border-line bg-white px-2.5 py-1.5 text-sm"
            >
              <option value="low">Low and above (all tickets)</option>
              <option value="normal">Normal and above</option>
              <option value="high">High and urgent</option>
              <option value="urgent">Urgent only</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted" htmlFor="zd-link">
              Link tickets to customers by
            </label>
            <select
              id="zd-link"
              value={draft.link_by}
              onChange={(e) => setDraft((d) => ({ ...d, link_by: e.target.value as ZendeskConfig['link_by'] }))}
              className="mt-2 w-full rounded-md border border-line bg-white px-2.5 py-1.5 text-sm"
            >
              <option value="requester_email">Requester email (person, then account)</option>
              <option value="email_domain">Requester email domain (account only)</option>
            </select>
          </div>
        </div>
      </div>

      <div>
        <div className="mb-2 text-sm font-semibold">Field mapping</div>
        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-left text-[11px] uppercase tracking-wide text-muted">
                <th className="px-4 py-2 font-semibold">Zendesk field</th>
                <th className="w-8" />
                <th className="px-4 py-2 font-semibold">Gainsight CX field</th>
                <th className="px-4 py-2 font-semibold">Transform</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {draft.mappings.map((m, i) => (
                <tr key={m.source}>
                  <td className="px-4 py-2">
                    <code className="font-mono text-xs text-ink">{m.source}</code>
                  </td>
                  <td className="text-center text-slate-400">→</td>
                  <td className="px-4 py-2">
                    {m.editable ? (
                      <select value={m.target} onChange={(e) => setMapping(i, { target: e.target.value })} className="rounded-md border border-line bg-white px-2 py-1 font-mono text-xs">
                        {ticketFields.map((f) => (
                          <option key={f.name} value={f.name}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <code className={cx('font-mono text-xs', m.target.endsWith('_c') ? 'text-violet-700' : 'text-ink')}>{m.target}</code>
                    )}
                  </td>
                  <td className="px-4 py-2 text-xs text-muted">{m.transform ?? 'Direct'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {refoldNote ?? <span />}
        <div className="flex items-center gap-3">
          {message && <span className={cx('text-sm', message.tone === 'good' ? 'text-good' : 'text-bad')}>{message.text}</span>}
          {syncActive ? (
            <button onClick={() => save(false)} disabled={pending || !dirty} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
              {pending ? 'Saving…' : 'Save changes'}
            </button>
          ) : (
            <button onClick={() => save(true)} disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-60">
              {pending ? 'Activating…' : 'Save & activate sync'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
