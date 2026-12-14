import { handleApi, resolveModel } from '@/lib/api';

/**
 * Field catalogue for one object, for mapping UIs and Refold data-source workflows.
 * Returns the writable fields (standard and custom `_c`) plus `options` in the {name, value} shape
 * Refold expects from a data source.
 */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/[object]/fields'>) {
  const { object } = await ctx.params;
  return handleApi(req, object, async () => {
    const model = resolveModel(object);
    const skip = new Set(['source', 'last_synced_at', 'account_id', 'contact_id']);
    const fields = model.fields
      .filter((f) => !f.readOnly && !skip.has(f.name))
      .map((f) => ({
        name: f.name,
        label: f.label,
        type: f.type,
        custom: !!f.custom,
        required: !!f.required,
        ...(f.enum ? { enum: [...f.enum] } : {}),
        ...(f.description ? { description: f.description } : {}),
      }));
    return {
      body: {
        object: model.name,
        fields,
        options: fields.map((f) => ({ name: f.custom ? `${f.label} (custom)` : f.label, value: f.name })),
      },
    };
  });
}
