import { handleApi } from '@/lib/api';
import { query } from '@/lib/db';

/** Connection test for integrations: confirms the API key and returns the tenant. */
export async function GET(req: Request) {
  return handleApi(req, null, async () => {
    const { rows } = await query<{ accounts: number; contacts: number; tickets: number }>(
      'select (select count(*) from accounts) accounts, (select count(*) from contacts) contacts, (select count(*) from tickets) tickets',
    );
    return {
      body: {
        tenant: { id: 'gscx-demo-tenant', name: 'Gainsight CX Demo', environment: 'sandbox' },
        api_version: 'v1',
        objects: rows[0],
      },
    };
  });
}
