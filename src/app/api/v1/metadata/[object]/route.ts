import { handleApi, resolveModel } from '@/lib/api';
import { describeObject } from '@/lib/metadata';

/** Metadata for one object. */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/metadata/[object]'>) {
  const { object } = await ctx.params;
  return handleApi(req, object, async () => ({ body: describeObject(resolveModel(object)) }));
}
