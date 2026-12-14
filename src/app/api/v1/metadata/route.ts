import { handleApi } from '@/lib/api';
import { describeAll } from '@/lib/metadata';

/** Metadata for every object: fields (standard, custom and read-only), types, enums, references and endpoints. */
export async function GET(req: Request) {
  return handleApi(req, null, async () => ({ body: describeAll() }));
}
