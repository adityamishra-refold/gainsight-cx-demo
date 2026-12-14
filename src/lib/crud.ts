// Generic CRUD over the objects in models.ts: validation, reference checks, list
// filters, upsert by external id and bulk upsert. Used by the REST API.
import type pg from 'pg';
import { pool, query } from './db';
import { MODELS, type FieldDef, type ObjectDef } from './models';
import { ApiError, type ErrorDetail, validationError } from './errors';

type Row = Record<string, unknown>;
type Values = Record<string, unknown>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MAX_LIST_LIMIT = 200;
export const MAX_BULK = 1000;

// ------------------------------------------------------------------ validation

function coerce(field: FieldDef, raw: unknown): { value?: unknown; error?: ErrorDetail } {
  const bad = (message: string, code = 'invalid_field'): { error: ErrorDetail } => ({ error: { field: field.name, code, message } });

  if (raw === null || raw === undefined || (raw === '' && field.type !== 'string' && field.type !== 'text')) {
    if (field.required) return bad(`${field.name} is required.`, 'missing_required_field');
    return { value: null };
  }

  let value: unknown = raw;
  switch (field.type) {
    case 'string':
    case 'text': {
      if (typeof raw === 'number' || typeof raw === 'boolean') value = String(raw);
      else if (typeof raw !== 'string') return bad(`${field.name} must be a string.`);
      value = (value as string).trim();
      if (value === '') {
        if (field.required) return bad(`${field.name} is required.`, 'missing_required_field');
        return { value: null };
      }
      if (field.name.endsWith('email')) {
        if (!EMAIL_RE.test(value as string)) return bad(`${field.name} must be a valid email address, got "${raw}".`, 'invalid_email');
        value = (value as string).toLowerCase();
      }
      break;
    }
    case 'integer':
    case 'number': {
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
      if (!Number.isFinite(n)) return bad(`${field.name} must be a ${field.type}, got ${JSON.stringify(raw)}.`);
      if (field.type === 'integer' && !Number.isInteger(n)) return bad(`${field.name} must be a whole number, got ${raw}.`);
      if (field.min !== undefined && n < field.min) return bad(`${field.name} must be at least ${field.min}, got ${n}.`, 'out_of_range');
      if (field.max !== undefined && n > field.max) return bad(`${field.name} must be at most ${field.max}, got ${n}.`, 'out_of_range');
      value = n;
      break;
    }
    case 'boolean': {
      if (typeof raw === 'boolean') value = raw;
      else if (raw === 'true' || raw === 1 || raw === '1') value = true;
      else if (raw === 'false' || raw === 0 || raw === '0') value = false;
      else return bad(`${field.name} must be true or false, got ${JSON.stringify(raw)}.`);
      break;
    }
    case 'date': {
      if (typeof raw !== 'string' || !DATE_RE.test(raw) || Number.isNaN(Date.parse(raw)))
        return bad(`${field.name} must be a date in YYYY-MM-DD format, got ${JSON.stringify(raw)}.`, 'invalid_date_format');
      break;
    }
    case 'datetime': {
      if (typeof raw !== 'string' || !DATETIME_RE.test(raw) || Number.isNaN(Date.parse(raw)))
        return bad(`${field.name} must be an ISO 8601 timestamp (e.g. 2026-12-14T09:30:00Z), got ${JSON.stringify(raw)}.`, 'invalid_datetime_format');
      break;
    }
    case 'uuid': {
      if (typeof raw !== 'string' || !UUID_RE.test(raw)) return bad(`${field.name} must be a Gainsight CX id (UUID), got ${JSON.stringify(raw)}.`);
      break;
    }
    case 'string[]': {
      if (!Array.isArray(raw) || raw.some((x) => typeof x !== 'string')) return bad(`${field.name} must be an array of strings.`);
      value = raw.map((x) => (x as string).trim()).filter(Boolean);
      break;
    }
  }

  if (field.enum && !field.enum.includes(value as string)) {
    return bad(`${field.name} must be one of ${field.enum.join(', ')}; got ${JSON.stringify(raw)}.`, 'invalid_enum_value');
  }
  return { value };
}

export interface Validated {
  values: Values;
  ignored: string[];
  errors: ErrorDetail[];
}

export function validate(model: ObjectDef, body: unknown, mode: 'create' | 'update'): Validated {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { values: {}, ignored: [], errors: [{ code: 'invalid_body', message: 'Request body must be a JSON object.' }] };
  }
  const values: Values = {};
  const ignored: string[] = [];
  const errors: ErrorDetail[] = [];
  const byName = new Map(model.fields.map((f) => [f.name, f]));

  for (const [key, raw] of Object.entries(body as Row)) {
    const field = byName.get(key);
    if (!field || field.readOnly) {
      ignored.push(key);
      continue;
    }
    const { value, error } = coerce(field, raw);
    if (error) errors.push(error);
    else values[key] = value;
  }

  if (mode === 'create') {
    for (const f of model.fields) {
      if (f.required && !(f.name in (body as Row))) {
        errors.push({ field: f.name, code: 'missing_required_field', message: `${f.name} is required.` });
      }
    }
  }
  return { values, ignored, errors };
}

/**
 * Checks references and user mappings for a batch of validated records, filling in
 * Gainsight CX ids resolved from external ids. Adds errors in place.
 */
async function checkReferences(model: ObjectDef, batch: Validated[], db: pg.Pool | pg.PoolClient = pool) {
  const refFields = model.fields.filter((f) => f.reference);
  for (const f of refFields) {
    const target = MODELS[f.reference!.object];
    const col = f.reference!.via;
    const wanted = new Set<string>();
    for (const r of batch) if (r.values[f.name] != null && r.errors.length === 0) wanted.add(String(r.values[f.name]));
    if (wanted.size === 0) continue;
    const { rows } = await db.query(`select id, external_id from ${target.table} where ${col} = any($1::${col === 'id' ? 'uuid' : 'text'}[])`, [
      [...wanted],
    ]);
    const found = new Map(rows.map((row) => [String(row[col]), row.id as string]));
    const idField = f.name.replace(/_external_id$/, '_id');
    for (const r of batch) {
      const v = r.values[f.name];
      if (v == null) {
        if (f.reference!.via === 'external_id' && v === null && !(idField in r.values)) r.values[idField] = null;
        continue;
      }
      const id = found.get(String(v));
      if (!id) {
        r.errors.push({
          field: f.name,
          code: 'reference_not_found',
          message: `No ${target.singular} with ${col} "${v}". Sync the ${target.singular} first, then retry this record.`,
        });
      } else if (f.reference!.via === 'external_id' && !(idField in r.values)) {
        r.values[idField] = id;
      }
    }
  }

  if (model.name === 'tickets') {
    const emails = new Set<string>();
    for (const r of batch) if (typeof r.values.assignee_email === 'string') emails.add(r.values.assignee_email);
    if (emails.size) {
      const { rows } = await db.query('select lower(email) as email from users where lower(email) = any($1::text[])', [[...emails]]);
      const known = new Set(rows.map((row) => row.email as string));
      for (const r of batch) {
        const e = r.values.assignee_email;
        if (typeof e === 'string' && !known.has(e)) {
          r.errors.push({
            field: 'assignee_email',
            code: 'user_mapping_missing',
            message: `Assignee ${e} is not a Gainsight CX user. Map the agent to a Gainsight CX user (GET /api/v1/users) or leave the ticket unassigned.`,
          });
        }
      }
    }
  }
}

function withSyncDefaults(model: ObjectDef, values: Values, isUpsert: boolean): Values {
  if (!model.hasExternalId) return values;
  const out = { ...values };
  if (!('source' in out) || out.source == null) out.source = 'api';
  if (isUpsert && !('last_synced_at' in out)) out.last_synced_at = new Date().toISOString();
  return out;
}

// ------------------------------------------------------------------ helpers

function translatePgError(e: unknown): never {
  const err = e as { code?: string; detail?: string; constraint?: string; message?: string };
  if (err.code === '23505') {
    const field = err.detail?.match(/\((?:lower\()?([a-z_]+)\)?\)=/)?.[1] ?? 'external_id';
    throw new ApiError(409, `duplicate_${field}`, `A record with this ${field} already exists. Use PUT …/external/{external_id} to upsert.`, [
      { field, code: `duplicate_${field}`, message: err.detail ?? 'Duplicate value' },
    ]);
  }
  if (err.code === '23514' || err.code === '22P02' || err.code === '22007' || err.code === '22008') {
    throw new ApiError(422, 'invalid_field', err.message ?? 'Invalid value', []);
  }
  throw e;
}

function assertUuid(model: ObjectDef, id: string) {
  if (!UUID_RE.test(id)) throw new ApiError(404, 'not_found', `No ${model.singular} with id ${id}.`);
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a == b;
  if (a instanceof Date) return typeof b === 'string' ? a.getTime() === Date.parse(b) : false;
  if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b);
  if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b);
  return String(a) === String(b);
}

// ------------------------------------------------------------------ reads

export async function list(model: ObjectDef, params: URLSearchParams) {
  const page = Math.max(1, parseInt(params.get('page') ?? '1', 10) || 1);
  const limit = Math.min(MAX_LIST_LIMIT, Math.max(1, parseInt(params.get('limit') ?? '50', 10) || 50));
  const where: string[] = [];
  const args: unknown[] = [];
  const arg = (v: unknown) => {
    args.push(v);
    return `$${args.length}`;
  };

  const q = params.get('q')?.trim();
  if (q) {
    const p = arg(`%${q}%`);
    where.push(`(${model.search.map((c) => `${c} ilike ${p}`).join(' or ')})`);
  }
  const updatedSince = params.get('updated_since');
  if (updatedSince) {
    if (Number.isNaN(Date.parse(updatedSince))) throw new ApiError(400, 'invalid_parameter', 'updated_since must be an ISO 8601 timestamp.');
    where.push(`updated_at >= ${arg(updatedSince)}`);
  }
  const common = model.hasExternalId ? ['external_id', 'source'] : [];
  for (const name of [...common, ...model.filters]) {
    const v = params.get(name);
    if (v == null || v === '') continue;
    if (name.endsWith('_id') && !name.endsWith('external_id') && !UUID_RE.test(v)) {
      throw new ApiError(400, 'invalid_parameter', `${name} must be a UUID.`);
    }
    where.push(name.endsWith('email') ? `lower(${name}) = lower(${arg(v)})` : `${name} = ${arg(v)}`);
  }

  const sortParam = params.get('sort') ?? '-updated_at';
  const sortField = sortParam.replace(/^-/, '');
  if (!model.fields.some((f) => f.name === sortField)) throw new ApiError(400, 'invalid_parameter', `Cannot sort by ${sortField}.`);
  const dir = sortParam.startsWith('-') ? 'desc' : 'asc';

  const whereSql = where.length ? `where ${where.join(' and ')}` : '';
  const countArgs = [...args];
  const offset = (page - 1) * limit;
  const [rows, count] = await Promise.all([
    query(`select * from ${model.table} ${whereSql} order by ${sortField} ${dir} nulls last, id limit ${arg(limit)} offset ${arg(offset)}`, args),
    query<{ total: number }>(`select count(*)::bigint as total from ${model.table} ${whereSql}`, countArgs),
  ]);
  const total = count.rows[0].total;
  const hasMore = offset + rows.rows.length < total;
  return { data: rows.rows, page, limit, total, has_more: hasMore, next_page: hasMore ? page + 1 : null };
}

export async function getById(model: ObjectDef, id: string): Promise<Row> {
  assertUuid(model, id);
  const { rows } = await query(`select * from ${model.table} where id = $1`, [id]);
  if (!rows[0]) throw new ApiError(404, 'not_found', `No ${model.singular} with id ${id}.`);
  return rows[0];
}

export async function getByExternalId(model: ObjectDef, externalId: string): Promise<Row> {
  if (!model.hasExternalId) throw new ApiError(404, 'not_found', `${model.label} have no external ids.`);
  const { rows } = await query(`select * from ${model.table} where external_id = $1`, [externalId]);
  if (!rows[0]) throw new ApiError(404, 'not_found', `No ${model.singular} with external_id ${externalId}.`);
  return rows[0];
}

// ------------------------------------------------------------------ writes

async function insertRow(model: ObjectDef, values: Values): Promise<Row> {
  const cols = Object.keys(values);
  const sql = cols.length
    ? `insert into ${model.table} (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning *`
    : `insert into ${model.table} default values returning *`;
  try {
    const { rows } = await query(sql, cols.map((c) => values[c]));
    return rows[0];
  } catch (e) {
    translatePgError(e);
  }
}

async function updateRow(model: ObjectDef, id: string, values: Values): Promise<Row> {
  const cols = Object.keys(values);
  if (!cols.length) return getById(model, id);
  const sql = `update ${model.table} set ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')} where id = $${cols.length + 1} returning *`;
  try {
    const { rows } = await query(sql, [...cols.map((c) => values[c]), id]);
    if (!rows[0]) throw new ApiError(404, 'not_found', `No ${model.singular} with id ${id}.`);
    return rows[0];
  } catch (e) {
    if (e instanceof ApiError) throw e;
    translatePgError(e);
  }
}

export async function create(model: ObjectDef, body: unknown) {
  const v = validate(model, body, 'create');
  if (v.errors.length === 0) await checkReferences(model, [v]);
  if (v.errors.length) throw validationError(v.errors);
  const record = await insertRow(model, withSyncDefaults(model, v.values, false));
  return { record, ignored: v.ignored };
}

export async function update(model: ObjectDef, id: string, body: unknown) {
  assertUuid(model, id);
  const v = validate(model, body, 'update');
  if (v.errors.length === 0) await checkReferences(model, [v]);
  if (v.errors.length) throw validationError(v.errors);
  const record = await updateRow(model, id, v.values);
  return { record, ignored: v.ignored };
}

export async function remove(model: ObjectDef, id: string) {
  assertUuid(model, id);
  const { rows } = await query(`delete from ${model.table} where id = $1 returning id`, [id]);
  if (!rows[0]) throw new ApiError(404, 'not_found', `No ${model.singular} with id ${id}.`);
  return { id, deleted: true };
}

export async function removeByExternalId(model: ObjectDef, externalId: string) {
  const row = await getByExternalId(model, externalId);
  return remove(model, row.id as string);
}

export type UpsertResult = 'created' | 'updated' | 'unchanged';

export async function upsertByExternalId(model: ObjectDef, externalId: string, body: unknown) {
  if (!model.hasExternalId) throw new ApiError(404, 'not_found', `${model.label} have no external ids.`);
  const raw = body && typeof body === 'object' && !Array.isArray(body) ? { ...(body as Row), external_id: externalId } : body;
  const { rows } = await query(`select * from ${model.table} where external_id = $1`, [externalId]);
  const existing = rows[0];

  const v = validate(model, raw, existing ? 'update' : 'create');
  if (v.errors.length === 0) await checkReferences(model, [v]);
  if (v.errors.length) throw validationError(v.errors);

  if (!existing) {
    const record = await insertRow(model, withSyncDefaults(model, v.values, true));
    return { record, result: 'created' as UpsertResult, ignored: v.ignored };
  }
  const changed = Object.keys(v.values).filter((k) => k !== 'last_synced_at' && !same(existing[k], v.values[k]));
  if (changed.length === 0) return { record: existing, result: 'unchanged' as UpsertResult, ignored: v.ignored };
  const values: Values = { last_synced_at: new Date().toISOString() };
  for (const k of [...changed, ...('last_synced_at' in v.values ? ['last_synced_at'] : [])]) values[k] = v.values[k];
  const record = await updateRow(model, existing.id as string, values);
  return { record, result: 'updated' as UpsertResult, ignored: v.ignored };
}

export interface BulkResult {
  index: number;
  external_id: string | null;
  id: string | null;
  result: UpsertResult | 'failed';
  error?: { code: string; message: string; details: ErrorDetail[] };
}

/** Upserts up to MAX_BULK records on external_id (plain insert for records without one). */
export async function bulkUpsert(model: ObjectDef, body: unknown) {
  if (!model.hasExternalId) throw new ApiError(404, 'not_found', `Bulk upsert is not available for ${model.name}.`);
  const records = Array.isArray(body) ? body : (body as { records?: unknown })?.records;
  if (!Array.isArray(records)) throw new ApiError(400, 'invalid_body', 'Send an array of records, or { "records": [...] }.');
  if (records.length > MAX_BULK) throw new ApiError(413, 'too_many_records', `At most ${MAX_BULK} records per call; got ${records.length}.`);

  const validated = records.map((r) => validate(model, r, 'create'));
  await checkReferences(model, validated);

  const results: BulkResult[] = validated.map((v, index) => ({
    index,
    external_id: (v.values.external_id as string | undefined) ?? null,
    id: null,
    result: v.errors.length ? 'failed' : 'unchanged',
    ...(v.errors.length ? { error: validationError(v.errors).toJSON().error } : {}),
  }));

  // last occurrence of an external id wins
  const lastIndex = new Map<string, number>();
  validated.forEach((v, i) => {
    if (!v.errors.length && v.values.external_id) lastIndex.set(v.values.external_id as string, i);
  });

  const groups = new Map<string, number[]>();
  validated.forEach((v, i) => {
    if (v.errors.length) return;
    const ext = v.values.external_id as string | undefined;
    if (ext && lastIndex.get(ext) !== i) {
      results[i].result = 'failed';
      results[i].error = { code: 'duplicate_in_batch', message: `external_id ${ext} appears again later in this batch; the later record was used.`, details: [] };
      return;
    }
    v.values = withSyncDefaults(model, v.values, !!ext);
    const sig = (ext ? 'U|' : 'I|') + Object.keys(v.values).sort().join(',');
    if (!groups.has(sig)) groups.set(sig, []);
    groups.get(sig)!.push(i);
  });

  const client = await pool.connect();
  try {
    for (const [sig, idxs] of groups) {
      const upsert = sig.startsWith('U|');
      const cols = sig.slice(2).split(',');
      for (let start = 0; start < idxs.length; start += 500) {
        const chunk = idxs.slice(start, start + 500);
        const args: unknown[] = [];
        const tuples = chunk.map((i) => `(${cols.map((c) => (args.push(validated[i].values[c]), `$${args.length}`)).join(', ')})`);
        const compare = cols.filter((c) => c !== 'external_id' && c !== 'last_synced_at');
        let sql = `insert into ${model.table} as t (${cols.join(', ')}) values ${tuples.join(', ')}`;
        if (upsert) {
          sql += ` on conflict (external_id) do update set ${cols.filter((c) => c !== 'external_id').map((c) => `${c} = excluded.${c}`).join(', ')}`;
          if (compare.length) sql += ` where (${compare.map((c) => `t.${c}`).join(', ')}) is distinct from (${compare.map((c) => `excluded.${c}`).join(', ')})`;
        }
        sql += ' returning id, external_id, (xmax = 0) as inserted';
        try {
          const { rows } = await client.query(sql, args);
          const byExt = new Map(rows.map((r) => [r.external_id as string, r]));
          rows.forEach((r, k) => {
            if (!upsert) {
              results[chunk[k]].id = r.id;
              results[chunk[k]].result = 'created';
            }
          });
          if (upsert) {
            const missing: string[] = [];
            for (const i of chunk) {
              const ext = validated[i].values.external_id as string;
              const r = byExt.get(ext);
              if (r) {
                results[i].id = r.id as string;
                results[i].result = r.inserted ? 'created' : 'updated';
              } else missing.push(ext);
            }
            if (missing.length) {
              const { rows: same } = await client.query(`select id, external_id from ${model.table} where external_id = any($1::text[])`, [missing]);
              const ids = new Map(same.map((r) => [r.external_id as string, r.id as string]));
              for (const i of chunk) {
                const ext = validated[i].values.external_id as string;
                if (!byExt.has(ext)) {
                  results[i].id = ids.get(ext) ?? null;
                  results[i].result = 'unchanged';
                }
              }
            }
          }
        } catch (e) {
          const err = e as { message?: string; code?: string };
          for (const i of chunk) {
            results[i].result = 'failed';
            results[i].error = { code: 'write_failed', message: err.message ?? 'Database write failed', details: [] };
          }
        }
      }
    }
  } finally {
    client.release();
  }

  const summary = { received: records.length, created: 0, updated: 0, unchanged: 0, failed: 0 };
  for (const r of results) summary[r.result]++;
  return { summary, results };
}
