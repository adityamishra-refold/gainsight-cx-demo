import { connection } from 'next/server';
import { LINKED_ACCOUNT_ID, REFOLD_BASE_URL, ZENDESK_SLUG, getSessionToken, refoldConfigured } from '@/lib/refold';

/**
 * Session token for the Refold frontend SDK (@refoldai/refold-js), scoped to the
 * Gainsight CX linked account. The org API key stays on the server.
 */
export async function GET() {
  await connection();
  if (!refoldConfigured()) {
    return Response.json({ error: { code: 'refold_not_configured', message: 'Set REFOLD_API_KEY to mint Refold session tokens.' } }, { status: 503 });
  }
  try {
    const { token, expires_in } = await getSessionToken();
    return Response.json(
      { token, expires_in, linked_account_id: LINKED_ACCOUNT_ID, base_url: REFOLD_BASE_URL, slugs: { zendesk: ZENDESK_SLUG } },
      { headers: { 'cache-control': 'no-store' } },
    );
  } catch (e) {
    const status = (e as { status?: number }).status ?? 502;
    return Response.json({ error: { code: 'refold_error', message: e instanceof Error ? e.message : String(e) } }, { status: status >= 500 ? 502 : status });
  }
}
