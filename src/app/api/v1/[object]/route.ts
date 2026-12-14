import { handleApi, ignoredHeader, readJson, resolveModel } from '@/lib/api';
import { create, list } from '@/lib/crud';

export async function GET(req: Request, ctx: RouteContext<'/api/v1/[object]'>) {
  const { object } = await ctx.params;
  return handleApi(req, object, async () => {
    const model = resolveModel(object);
    const result = await list(model, new URL(req.url).searchParams);
    return { body: result, records: result.data.length };
  });
}

export async function POST(req: Request, ctx: RouteContext<'/api/v1/[object]'>) {
  const { object } = await ctx.params;
  return handleApi(req, object, async () => {
    const model = resolveModel(object);
    const { record, ignored } = await create(model, await readJson(req));
    return { body: record, status: 201, headers: ignoredHeader(ignored), records: 1, result: 'created' };
  });
}
