import { after, connection } from 'next/server';
import { unstable_rethrow } from 'next/navigation';
import { timingSafeEqual } from 'node:crypto';
import { ApiError } from './errors';
import { query } from './db';
import { getModel, type ObjectDef } from './models';

export interface ApiOutcome {
  body: unknown;
  status?: number;
  headers?: Record<string, string>;
  /** For the API log: how many records the call touched, and the upsert result if any. */
  records?: number;
  result?: string;
}

function keyMatches(given: string | null): boolean {
  const expected = process.env.GSCX_API_KEY;
  if (!expected) throw new ApiError(500, 'server_misconfigured', 'GSCX_API_KEY is not set on the server.');
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function presentedKey(req: Request): string | null {
  const header = req.headers.get('x-api-key');
  if (header) return header.trim();
  const auth = req.headers.get('authorization');
  if (auth?.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return null;
}

export function resolveModel(name: string): ObjectDef {
  const model = getModel(name);
  if (!model) throw new ApiError(404, 'unknown_object', `Unknown object "${name}". Available: accounts, contacts, tickets, users.`);
  return model;
}

export async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, 'invalid_json', 'Request body is not valid JSON.');
  }
}

/** Wraps a REST handler: API key auth, error envelope, and a row in the API log. */
export async function handleApi(req: Request, object: string | null, fn: () => Promise<ApiOutcome>): Promise<Response> {
  await connection(); // always request-time: never prerendered
  const started = Date.now();
  let status = 500;
  let errorCode: string | undefined;
  let outcome: ApiOutcome | undefined;
  let response: Response;

  try {
    if (!keyMatches(presentedKey(req))) {
      throw new ApiError(401, 'unauthorized', 'Missing or invalid API key. Send it in the X-API-Key header.');
    }
    outcome = await fn();
    status = outcome.status ?? 200;
    response =
      status === 204
        ? new Response(null, { status, headers: outcome.headers })
        : Response.json(outcome.body, { status, headers: outcome.headers });
  } catch (e) {
    unstable_rethrow(e);
    const err =
      e instanceof ApiError
        ? e
        : (console.error('[api] unhandled error', e), new ApiError(500, 'internal_error', 'Something went wrong on our side. The error was logged.'));
    status = err.status;
    errorCode = err.code;
    response = Response.json(err.toJSON(), { status });
  }

  const url = new URL(req.url);
  if (status !== 401) {
    after(async () => {
      try {
        await query(
          `insert into api_log (method, path, status, object, records, result, error_code, duration_ms, client)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            req.method,
            url.pathname + url.search,
            status,
            object,
            outcome?.records ?? null,
            outcome?.result ?? null,
            errorCode ?? null,
            Date.now() - started,
            (req.headers.get('user-agent') ?? '').slice(0, 120) || null,
          ],
        );
      } catch (e) {
        console.error('[api] could not write api_log', e);
      }
    });
  }
  return response;
}

export function ignoredHeader(ignored: string[]): Record<string, string> {
  return ignored.length ? { 'X-Ignored-Fields': ignored.join(',') } : {};
}
