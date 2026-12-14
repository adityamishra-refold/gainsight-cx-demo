'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createProjectPortalUrl } from '@/app/actions';

/**
 * Opens the integration's Refold project config in the hosted Connect Portal (new tab).
 * When that tab closes, the page refreshes so the settings shown here match Refold.
 */
export function ConfigureOnRefold({ app }: { app: 'zendesk' | 'hubspot' }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setError(null);
    // Open synchronously so the popup isn't blocked, then point it at the minted URL.
    const tab = window.open('about:blank', '_blank');
    setBusy(true);
    const r = await createProjectPortalUrl(app);
    setBusy(false);
    if (!r.url) {
      tab?.close();
      setError(r.error ?? 'Could not open Refold.');
      return;
    }
    if (!tab) {
      window.location.href = r.url;
      return;
    }
    tab.location.href = r.url;
    const timer = window.setInterval(() => {
      if (tab.closed) {
        window.clearInterval(timer);
        router.refresh();
      }
    }, 1000);
  };

  return (
    <span className="inline-flex items-center gap-2">
      {error && <span className="text-xs text-bad">{error}</span>}
      <button
        type="button"
        onClick={open}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-60"
      >
        {busy ? 'Opening…' : 'Configure on Refold'}
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
        </svg>
      </button>
    </span>
  );
}
