import { handleApi, ignoredHeader, readJson, resolveModel } from '@/lib/api';
import { getById, remove, update } from '@/lib/crud';

type Ctx = RouteContext<'/api/v1/[object]/[id]'>;

export async function GET(req: Request, ctx: Ctx) {
  const { object, id } = await ctx.params;
  return handleApi(req, object, async () => ({ body: await getById(resolveModel(object), id), records: 1 }));
}

async function patch(req: Request, ctx: Ctx) {
  const { object, id } = await ctx.params;
  return handleApi(req, object, async () => {
    const { record, ignored } = await update(resolveModel(object), id, await readJson(req));
    return { body: record, headers: ignoredHeader(ignored), records: 1, result: 'updated' };
  });
}

export const PATCH = patch;
export const PUT = patch;

export async function DELETE(req: Request, ctx: Ctx) {
  const { object, id } = await ctx.params;
  return handleApi(req, object, async () => ({ body: await remove(resolveModel(object), id), records: 1, result: 'deleted' }));
}
