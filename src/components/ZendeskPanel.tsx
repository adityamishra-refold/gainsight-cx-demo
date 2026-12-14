'use client';

import { useCallback, useEffect, useState, useTransition, type ReactNode } from 'react';
import { connectZendesk, disconnectZendesk, setZendeskActive, syncZendeskConnection } from '@/app/actions';
import { Modal } from './Modal';
import { cx } from './ui';
import { accountLabel, isAppConnected, useRefold } from './useRefold';
import { usePortalConnect } from './usePortalConnect';
import { StopButton } from './StopButton';
import { ConfigureOnRefold } from './ConfigureOnRefold';

interface Props {
  status: 'connected' | 'disconnected';
  syncActive: boolean;
  /** REFOLD_API_KEY is set: connect through the Refold SDK and Connect Portal. */
  refoldEnabled: boolean;
  zendeskSlug: string;
  /** The ticket-sync workflow is published in Refold (REFOLD_ZENDESK_WORKFLOW_ID is set). */
  workflowReady: boolean;
  connectedAgo: string | null;
  activatedAgo: string | null;
  /** The Refold project settings form, rendered on the server (Suspense) and passed in. */
  settings: ReactNode;
}

export function ZendeskPanel({ status, syncActive, refoldEnabled, zendeskSlug, workflowReady, connectedAgo, activatedAgo, settings }: Props) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [rehearsal, setRehearsal] = useState(false);
  const [account, setAccount] = useState<string | null>(null);
  const { client, error: refoldError } = useRefold(refoldEnabled);

  const fail = (e: unknown) => setMessage({ tone: 'bad', text: e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e) });

  /** Asks Refold whether Zendesk is connected for the Gainsight_CX linked account, and records it. */
  const check = useCallback(async () => {
    if (!client) return null;
    const app = await client.sdk.getApp(zendeskSlug);
    const connected = isAppConnected(app);
    const first = app.connected_accounts?.find((a) => a.status !== 'expired');
    setAccount(accountLabel(first?.identifier));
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
        setAccount(accountLabel(first?.identifier));
        const connected = isAppConnected(app);
        if (connected !== (status === 'connected')) await syncZendeskConnection(connected);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [client, zendeskSlug, status]);

  const portal = usePortalConnect({ slug: 'zendesk', check });
  const openPortal = () =>
    portal.open((error) => {
      if (!refoldEnabled) setRehearsal(true);
      else setMessage({ tone: 'bad', text: error ?? 'Could not open the Refold connect portal.' });
    });

  const setActive = (active: boolean) =>
    start(async () => {
      const r = await setZendeskActive(active);
      setMessage({ tone: r.ok ? 'good' : 'bad', text: r.message });
    });

  const disconnect = () =>
    start(async () => {
      try {
        if (syncActive) await setZendeskActive(false);
        if (client) await client.sdk.disconnect(zendeskSlug);
        await disconnectZendesk();
        setAccount(null);
      } catch (e) {
        fail(e);
      }
    });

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
              {portal.waiting
                ? 'Finish connecting in the Refold tab that just opened. This page updates by itself once Zendesk is connected.'
                : 'Opens the secure Refold connect portal. Credentials are stored by Refold, never in Gainsight CX.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {portal.waiting && (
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
            <button onClick={openPortal} disabled={portal.opening} className="rounded-lg bg-[#03363d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0b4a52] disabled:opacity-60">
              {portal.waiting ? 'Reopen portal' : portal.opening ? 'Opening…' : 'Connect Zendesk'}
            </button>
            {portal.waiting && <StopButton onClick={portal.cancel} />}
          </div>
        </div>
        <div className="flex items-center justify-between">
          {refoldNote}
          {(message || portal.error) && <span className="text-sm text-bad">{message?.text ?? portal.error}</span>}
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
              Zendesk is connected{account ? ` as ${account}` : ''}{connectedAgo ? ` · ${connectedAgo}` : ''}. Save the settings below, then activate the sync.
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={disconnect} disabled={pending} className="rounded-md px-2 py-1 text-xs font-medium text-muted hover:text-bad">
            Disconnect
          </button>
        </div>
      </div>

      <div>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-sm font-semibold">Sync settings</div>
            <div className="text-xs text-muted">Zendesk → Gainsight CX · every 1 minute · stored in the Refold project &quot;Gainsight CX - Zendesk&quot;</div>
          </div>
          <ConfigureOnRefold app="zendesk" />
        </div>
        {settings}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        {refoldNote ?? <span />}
        <div className="flex items-center gap-3">
          {message && <span className={cx('text-sm', message.tone === 'good' ? 'text-good' : 'text-bad')}>{message.text}</span>}
          {syncActive ? (
            <button onClick={() => setActive(false)} disabled={pending} className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-canvas disabled:opacity-60">
              {pending ? 'Pausing…' : 'Pause sync'}
            </button>
          ) : (
            <button
              onClick={() => setActive(true)}
              disabled={pending || !workflowReady}
              title={workflowReady ? 'Turn on the ticket-sync workflow in Refold' : 'The sync workflow is not published yet'}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-50"
            >
              {pending ? 'Activating…' : 'Activate sync'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
