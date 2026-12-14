import { connection } from 'next/server';
import { PROJECT_IDS, getProjectConfig, refoldConfigured, type ProjectKey } from '@/lib/refold';
import { RefoldConfigForm } from './RefoldConfigForm';

/** Loads a Refold project's config for Gainsight_CX (options resolved from data sources) and renders the form. */
export async function ProjectSettings({ app }: { app: ProjectKey }) {
  await connection();
  const projectId = PROJECT_IDS[app];
  if (!refoldConfigured() || !projectId) {
    return <p className="text-sm text-muted">Settings live in Refold. Set REFOLD_API_KEY and REFOLD_{app.toUpperCase()}_PROJECT_ID to show them here.</p>;
  }
  const result = await getProjectConfig(projectId).then(
    (cfg) => ({ cfg, error: null }),
    (e: unknown) => ({ cfg: null, error: e instanceof Error ? e.message : String(e) }),
  );
  if (!result.cfg) return <p className="text-sm text-bad">Could not load settings from Refold: {result.error}</p>;
  const { cfg } = result;
  return <RefoldConfigForm app={app} fields={cfg.fields} errors={cfg.field_errors} />;
}
