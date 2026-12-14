import { handleApi, ignoredHeader, readJson, resolveModel } from '@/lib/api';
import { getByExternalId, removeByExternalId, upsertByExternalId } from '@/lib/crud';

type Ctx = RouteContext<'/api/v1/[object]/external/[externalId]'>;

export async function GET(req: Request, ctx: Ctx) {
  const { object, externalId } = await ctx.params;
  return handleApi(req, object, async () => ({ body: await getByExternalId(resolveModel(object), decodeURIComponent(externalId)), records: 1 }));
}

/** Idempotent upsert keyed on the source system's id. */
export async function PUT(req: Request, ctx: Ctx) {
  const { object, externalId } = await ctx.params;
  return handleApi(req, object, async () => {
    const { record, result, ignored } = await upsertByExternalId(resolveModel(object), decodeURIComponent(externalId), await readJson(req));
    return {
      body: record,
      status: result === 'created' ? 201 : 200,
      headers: { 'X-Upsert-Result': result, ...ignoredHeader(ignored) },
      records: 1,
      result,
    };
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  const { object, externalId } = await ctx.params;
  return handleApi(req, object, async () => ({
    body: await removeByExternalId(resolveModel(object), decodeURIComponent(externalId)),
    records: 1,
    result: 'deleted',
  }));
}
