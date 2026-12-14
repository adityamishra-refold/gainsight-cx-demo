'use client';

import { useEffect, useState } from 'react';
import { Refold } from '@refoldai/refold-js';

export interface RefoldClient {
  sdk: Refold;
  linkedAccountId: string;
}

let shared: Promise<RefoldClient> | null = null;

async function load(): Promise<RefoldClient> {
  const res = await fetch('/api/refold/token', { cache: 'no-store' });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message ?? `Could not get a Refold session token (HTTP ${res.status}).`);
  return { sdk: new Refold({ token: body.token, baseUrl: body.base_url }), linkedAccountId: body.linked_account_id };
}

/** The Refold frontend SDK, authenticated with a session token minted by /api/refold/token. */
export function getRefold(): Promise<RefoldClient> {
  if (!shared) shared = load().catch((e) => ((shared = null), Promise.reject(e)));
  return shared;
}

export function useRefold(enabled: boolean) {
  const [client, setClient] = useState<RefoldClient | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    getRefold().then(
      (c) => live && setClient(c),
      (e) => live && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
    };
  }, [enabled]);
  return { client, error };
}

export function isAppConnected(app: { connected?: boolean; connected_accounts?: { status?: string }[] } | null | undefined): boolean {
  if (!app) return false;
  if (app.connected_accounts?.length) return app.connected_accounts.some((a) => !a.status || String(a.status).toLowerCase() === 'active');
  return Boolean(app.connected);
}

/**
 * Readable name for a connected account. Refold returns `identifier` as a string for some apps
 * and as an object for others (HubSpot: { portalId, hub_domain, … }; Zendesk: { subdomain, … }).
 */
export function accountLabel(identifier: unknown): string | null {
  if (identifier == null || identifier === '') return null;
  if (typeof identifier !== 'object') return String(identifier);
  const o = identifier as Record<string, unknown>;
  const domain = o.hub_domain ?? o.subdomain ?? o.domain ?? o.email ?? o.name;
  const id = o.portalId ?? o.account_id ?? o.id;
  if (domain && id) return `${domain} (portal ${id})`;
  if (domain) return String(domain);
  if (id) return String(id);
  return null;
}
