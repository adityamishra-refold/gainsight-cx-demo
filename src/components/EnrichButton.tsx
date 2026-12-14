'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { triggerHubspotEnrich, type EnrichResult } from '@/app/actions';
import { Modal } from './Modal';

export function EnrichButton({ disabled = false }: { disabled?: boolean }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<EnrichResult | null>(null);

  return (
    <>
      <button
        onClick={() => start(async () => setResult(await triggerHubspotEnrich()))}
        disabled={pending || disabled}
        className="inline-flex items-center gap-2 rounded-lg bg-[#ff7a59] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#f2683f] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" />
        </svg>
        {pending ? 'Triggering…' : 'Enrich from HubSpot'}
      </button>

      <Modal open={!!result} onClose={() => setResult(null)} title={result?.ok ? 'Sync triggered successfully' : result?.notConfigured ? 'HubSpot sync not configured' : 'Could not trigger the sync'}>
        {result?.ok ? (
          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-3 rounded-lg bg-good-soft p-3 text-good">
              <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M5 12.5 10 17l9-10" />
              </svg>
              <span>Refold is loading accounts and contacts from HubSpot into Gainsight CX. Accounts sync first, then contacts.</span>
            </div>
            {result.executionId && (
              <p className="text-muted">
                Execution <code className="font-mono text-ink">{result.executionId}</code>
              </p>
            )}
            <p className="text-muted">Large loads take a minute or two. Refresh Customers to watch records arrive.</p>
            <div className="flex justify-end gap-2 pt-1">
              <Link href="/accounts?source=hubspot" className="rounded-lg bg-ink px-3 py-1.5 text-sm font-medium text-white" onClick={() => setResult(null)}>
                View HubSpot customers
              </Link>
            </div>
          </div>
        ) : result?.notConfigured ? (
          <p className="text-sm text-muted">
            Set <code className="font-mono text-ink">HUBSPOT_ENRICH_URL</code> to the Refold API trigger of the HubSpot main workflow, then try again.
          </p>
        ) : (
          <div className="space-y-2 text-sm">
            <p className="text-muted">The Refold trigger returned an error{result?.status ? ` (HTTP ${result.status})` : ''}.</p>
            {result?.message && <pre className="max-h-40 overflow-auto rounded-lg bg-canvas p-3 font-mono text-xs text-ink">{result.message}</pre>}
          </div>
        )}
      </Modal>
    </>
  );
}
