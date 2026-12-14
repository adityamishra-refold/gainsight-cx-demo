import { buildOpenApi } from '@/lib/openapi';

/** Public (no API key): the OpenAPI 3 spec. Add ?download=1 to save it as a file. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const proto = req.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host;
  const spec = buildOpenApi(`${proto}://${host}`);
  const headers: Record<string, string> = { 'cache-control': 'no-store' };
  if (url.searchParams.has('download')) headers['content-disposition'] = 'attachment; filename="gainsight-cx-openapi.json"';
  return new Response(JSON.stringify(spec, null, 2), { headers: { 'content-type': 'application/json', ...headers } });
}
