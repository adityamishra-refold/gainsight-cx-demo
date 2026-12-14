'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { recordConnection } from '@/app/actions';
import { EnrichButton } from './EnrichButton';
import { Pill } from './ui';
import { accountLabel, isAppConnected, useRefold } from './useRefold';
import { usePortalConnect } from './usePortalConnect';
import { StopButton } from './StopButton';

/**
 * HubSpot connection for the Gainsight_CX linked account, read live from Refold.
 * Connect opens the Refold connect portal on HubSpot (?slug=hubspot); Disconnect calls refold.disconnect.
 */
export function HubspotControls({ refoldEnabled, slug }: { refoldEnabled: boolean; slug: string }) {
  const { client, error: sdkError } = useRefold(refoldEnabled);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!client) return;
    let live = true;
    client.sdk.getApp(slug).then(
      async (app) => {
        if (!live) return;
        const ok = isAppConnected(app);
        const first = app.connected_accounts?.find((a) => a.status !== 'expired');
        setConnected(ok);
        setAccount(accountLabel(first?.identifier));
        await recordConnection('hubspot', ok);
      },
      (e) => live && setError(e?.message ?? 'Could not read HubSpot status from Refold.'),
    );
    return () => {
      live = false;
    };
  }, [client, slug, version]);

  /** Asks Refold whether HubSpot is connected for Gainsight_CX; used while the portal is open. */
  const check = useCallback(async () => {
    if (!client) return null;
    const app = await client.sdk.getApp(slug);
    const ok = isAppConnected(app);
    const first = app.connected_accounts?.find((a) => a.status !== 'expired');
    setConnected(ok);
    setAccount(accountLabel(first?.identifier));
    if (ok) await recordConnection('hubspot', true);
    return ok;
  }, [client, slug]);

  const portal = usePortalConnect({ slug: 'hubspot', check });

  const disconnect = () => {
    if (!client) return;
    start(async () => {
      try {
        await client.sdk.disconnect(slug);
      } catch (e) {
        setError((e as { message?: string }).message ?? String(e));
      }
      setVersion((v) => v + 1);
    });
  };

  // Without Refold configured there is nothing to check: leave the load button usable for rehearsal.
  const canEnrich = !refoldEnabled || connected === true;

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {refoldEnabled &&
          (sdkError ? (
            <Pill tone="red">Refold unavailable</Pill>
          ) : connected === null ? (
            <Pill>Checking connection…</Pill>
          ) : connected ? (
            <Pill tone="green">Connected{account ? ` · ${account}` : ''}</Pill>
          ) : (
            <Pill tone="amber">Not connected</Pill>
          ))}
        {refoldEnabled && connected === false && (
          <>
            <button onClick={() => portal.open()} disabled={portal.opening || !client} className="rounded-lg bg-ink px-3.5 py-2 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-60">
              {portal.waiting ? 'Reopen portal' : portal.opening ? 'Opening…' : 'Connect HubSpot'}
            </button>
            {portal.waiting && (
              <>
                <span className="flex items-center gap-2 text-xs text-muted">
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-brand border-t-transparent" />
                  Waiting for HubSpot… finish in the Refold tab
                </span>
                <StopButton onClick={portal.cancel} />
              </>
            )}
          </>
        )}
        {refoldEnabled && connected && (
          <button onClick={disconnect} disabled={pending} className="rounded-md px-2 py-1 text-xs font-medium text-muted hover:text-bad">
            Disconnect
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <EnrichButton disabled={!canEnrich} />
        <Link href="/accounts?source=hubspot" className="text-sm font-medium text-brand hover:underline">
          View HubSpot customers
        </Link>
        {!canEnrich && connected === false && <span className="text-xs text-muted">Connect HubSpot first.</span>}
      </div>
      {(error || portal.error || sdkError) && <p className="text-sm text-bad">{error ?? portal.error ?? sdkError}</p>}
    </div>
  );
}
