// Server-only Refold client: mints session tokens for the Gainsight CX linked account,
// creates hosted connect URLs and triggers workflows. The org API key never reaches the browser.
import 'server-only';

export const REFOLD_BASE_URL = (process.env.REFOLD_BASE_URL || 'https://app.refold.ai').replace(/\/$/, '');
export const LINKED_ACCOUNT_ID = process.env.REFOLD_LINKED_ACCOUNT_ID || 'Gainsight_CX';
export const ZENDESK_SLUG = process.env.REFOLD_ZENDESK_SLUG || 'zendesk';

export function refoldConfigured(): boolean {
  return Boolean(process.env.REFOLD_API_KEY);
}

export class RefoldError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
  }
}

async function refoldFetch(path: string, init: RequestInit & { auth?: 'key' | { bearer: string } } = {}) {
  const { auth = 'key', headers, ...rest } = init;
  const h = new Headers(headers);
  h.set('content-type', 'application/json');
  if (auth === 'key') {
    if (!process.env.REFOLD_API_KEY) throw new RefoldError(500, 'REFOLD_API_KEY is not set.');
    h.set('x-api-key', process.env.REFOLD_API_KEY);
  } else {
    h.set('authorization', `Bearer ${auth.bearer}`);
  }
  const res = await fetch(`${REFOLD_BASE_URL}${path}`, { ...rest, headers: h, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const msg = (body as { message?: string; error?: string } | null)?.message ?? (body as { error?: string } | null)?.error ?? text.slice(0, 300);
    throw new RefoldError(res.status, `Refold ${init.method ?? 'GET'} ${path} failed (HTTP ${res.status}): ${msg}`, body);
  }
  return body;
}

// Session tokens last 7 days and Refold returns the current one until it expires, so a
// per-instance cache just saves a round trip.
const g = globalThis as unknown as { refoldToken?: { token: string; expiresAt: number } };

export async function getSessionToken(): Promise<{ token: string; expires_in: number }> {
  const cached = g.refoldToken;
  if (cached && cached.expiresAt - Date.now() > 10 * 60_000) {
    return { token: cached.token, expires_in: Math.floor((cached.expiresAt - Date.now()) / 1000) };
  }
  const body = (await refoldFetch('/api/v2/public/session-token', {
    method: 'POST',
    body: JSON.stringify({ linked_account_id: LINKED_ACCOUNT_ID }),
  })) as { token: string; expires_in?: number };
  const expiresIn = body.expires_in ?? 24 * 3600;
  g.refoldToken = { token: body.token, expiresAt: Date.now() + expiresIn * 1000 };
  return { token: body.token, expires_in: expiresIn };
}

/** Single-use hosted Connect Portal link (expires 5 minutes after it is minted). */
export async function createConnectUrl(properties: Record<string, unknown> = {}): Promise<string> {
  const { token } = await getSessionToken();
  const body = (await refoldFetch(`/api/v2/public/connect-url?linked_account_id=${encodeURIComponent(LINKED_ACCOUNT_ID)}`, {
    method: 'POST',
    auth: { bearer: token },
    body: JSON.stringify(properties),
  })) as { hosted_url?: string };
  if (!body?.hosted_url) throw new RefoldError(502, 'Refold did not return a hosted_url.', body);
  return body.hosted_url;
}

/** Runs a published workflow for the Gainsight CX linked account. Returns the execution id. */
export async function executeWorkflow(workflowId: string, target: { projectId?: string; slug?: string }, payload: Record<string, unknown>) {
  const headers: Record<string, string> = { linked_account_id: LINKED_ACCOUNT_ID };
  if (target.projectId) headers.project_id = target.projectId;
  else if (target.slug) headers.slug = target.slug;
  const body = (await refoldFetch(`/api/v2/public/workflow/${encodeURIComponent(workflowId)}/execute`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  })) as { execution_id?: string };
  return body?.execution_id;
}
