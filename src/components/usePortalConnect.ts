'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { createConnectPortalUrl } from '@/app/actions';

const POLL_MS = 3000;
const POLL_FOR_MS = 5 * 60_000;

/**
 * Opens the Refold connect portal for one app (…/connect/<code>?slug=<app>) in a new tab and
 * watches for the connection. Watching stops when the connection appears, when the portal tab
 * is closed (after one last check), after 5 minutes, or when cancel() is called.
 */
export function usePortalConnect({ slug, check }: { slug: 'zendesk' | 'hubspot'; check: () => Promise<boolean | null> }) {
  const [waiting, setWaiting] = useState(false);
  const [opening, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const tab = useRef<Window | null>(null);
  const until = useRef(0);

  useEffect(() => {
    if (!waiting) return;
    let busy = false;
    const id = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        const closed = !tab.current || tab.current.closed;
        const connected = await check().catch(() => null);
        if (connected || closed || Date.now() > until.current) {
          setWaiting(false);
          if (!connected && Date.now() > until.current) setError('Stopped waiting. Click Connect to try again.');
        }
      } finally {
        busy = false;
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [waiting, check]);

  const open = useCallback(
    (onUnavailable?: (error?: string) => void) => {
      setError(null);
      // Open the tab inside the click so the browser doesn't block it, then point it at the portal.
      const win = window.open('about:blank', '_blank');
      start(async () => {
        const r = await createConnectPortalUrl(slug);
        if (!r.url) {
          win?.close();
          if (onUnavailable) onUnavailable(r.error);
          else setError(r.error ?? 'Could not open the Refold connect portal.');
          return;
        }
        if (!win) {
          setError('Your browser blocked the new tab. Allow popups for this site and try again.');
          return;
        }
        win.location.href = r.url;
        tab.current = win;
        until.current = Date.now() + POLL_FOR_MS;
        setWaiting(true);
      });
    },
    [slug],
  );

  const cancel = useCallback(() => {
    setWaiting(false);
    if (tab.current && !tab.current.closed) tab.current.close();
    tab.current = null;
  }, []);

  return { waiting, opening, error, open, cancel };
}
