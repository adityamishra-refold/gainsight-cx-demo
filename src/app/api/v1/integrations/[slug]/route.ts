import { handleApi, readJson } from '@/lib/api';
import { query } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { zendeskConfig } from '@/lib/integrations';

type Ctx = RouteContext<'/api/v1/integrations/[slug]'>;

async function load(slug: string) {
  const { rows } = await query('select slug, status, sync_active, config, connected_at, activated_at, updated_at from integrations where slug = $1', [slug]);
  if (!rows[0]) throw new ApiError(404, 'not_found', `No integration "${slug}".`);
  const row = rows[0];
  if (slug === 'zendesk') row.config = zendeskConfig(row.config);
  return row;
}

/** Settings the customer chose in Gainsight CX. The Refold Zendesk workflow reads these on each run. */
export async function GET(req: Request, ctx: Ctx) {
  const { slug } = await ctx.params;
  return handleApi(req, 'integrations', async () => ({ body: await load(slug) }));
}

/** Lets Refold report connection state back, e.g. { "status": "connected" } after the connect portal completes. */
export async function PATCH(req: Request, ctx: Ctx) {
  const { slug } = await ctx.params;
  return handleApi(req, 'integrations', async () => {
    const body = (await readJson(req)) as { status?: string; sync_active?: boolean };
    if (body.status !== undefined && !['connected', 'disconnected'].includes(body.status)) {
      throw new ApiError(422, 'invalid_enum_value', 'status must be connected or disconnected.');
    }
    if (body.sync_active !== undefined && typeof body.sync_active !== 'boolean') {
      throw new ApiError(422, 'invalid_field', 'sync_active must be true or false.');
    }
    await query(
      `insert into integrations (slug, status, sync_active, connected_at, updated_at)
       values ($1, coalesce($2, 'disconnected'), coalesce($3, false), case when $2 = 'connected' then now() end, now())
       on conflict (slug) do update set
         status = coalesce($2, integrations.status),
         sync_active = case when $2 = 'disconnected' then false else coalesce($3, integrations.sync_active) end,
         connected_at = case when $2 = 'connected' and integrations.status <> 'connected' then now() else integrations.connected_at end,
         activated_at = case when $3 and not integrations.sync_active then now() else integrations.activated_at end,
         updated_at = now()`,
      [slug, body.status ?? null, body.sync_active ?? null],
    );
    return { body: await load(slug), result: 'updated' };
  });
}
