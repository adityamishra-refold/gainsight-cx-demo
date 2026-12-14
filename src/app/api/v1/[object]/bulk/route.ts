import { handleApi, readJson, resolveModel } from '@/lib/api';
import { bulkUpsert } from '@/lib/crud';

export const maxDuration = 300;

/** Bulk upsert on external_id, up to 1000 records per call. Per-record results; one bad record never fails the batch. */
export async function POST(req: Request, ctx: RouteContext<'/api/v1/[object]/bulk'>) {
  const { object } = await ctx.params;
  return handleApi(req, object, async () => {
    const out = await bulkUpsert(resolveModel(object), await readJson(req));
    const s = out.summary;
    return {
      body: out,
      status: s.failed === s.received && s.received > 0 ? 422 : 200,
      records: s.received,
      result: `created ${s.created}, updated ${s.updated}, unchanged ${s.unchanged}, failed ${s.failed}`,
    };
  });
}
