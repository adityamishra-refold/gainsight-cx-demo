import type { ReactNode } from 'react';
import { MODELS, type ObjectName } from '@/lib/models';
import { ago, date, dateTime, humanize, num } from '@/lib/format';
import { Card, FieldGrid, Pill, SourcePill } from './ui';

type Row = Record<string, unknown>;

const SKIP = new Set(['id', 'created_at', 'updated_at', 'external_id', 'source', 'last_synced_at', 'account_id', 'contact_id', 'account_external_id', 'contact_external_id']);

export function fmtValue(type: string, v: unknown, enumField = false): string {
  if (v === null || v === undefined || v === '') return '—';
  if (Array.isArray(v)) return v.length ? v.join(', ') : '—';
  if (type === 'date') return date(v);
  if (type === 'datetime') return dateTime(v);
  if (type === 'boolean') return v ? 'Yes' : 'No';
  if (type === 'number' || type === 'integer') return num(v);
  if (enumField) return humanize(v);
  return String(v);
}

/** Standard fields, custom (_c) fields and sync details for one record, driven by the model definition. */
export function RecordFields({ object, row, overrides = {} }: { object: ObjectName; row: Row; overrides?: Record<string, ReactNode> }) {
  const model = MODELS[object];
  const standard = model.fields.filter((f) => !f.custom && !SKIP.has(f.name));
  const custom = model.fields.filter((f) => f.custom);
  const item = (f: (typeof model.fields)[number]) => ({ label: f.label, api: f.name, value: overrides[f.name] ?? fmtValue(f.type, row[f.name], !!f.enum) });

  return (
    <>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Details" className="xl:col-span-2">
          <FieldGrid items={standard.map(item)} />
        </Card>
        <Card title="Sync details">
          <FieldGrid
            cols={2}
            items={[
              { label: 'Source', api: 'source', value: <SourcePill source={row.source} /> },
              { label: 'External ID', api: 'external_id', value: <code className="font-mono text-xs">{(row.external_id as string) ?? '—'}</code> },
              { label: 'Last synced', api: 'last_synced_at', value: row.last_synced_at ? `${dateTime(row.last_synced_at)} (${ago(row.last_synced_at)})` : '—' },
              { label: 'Created', value: dateTime(row.created_at) },
              { label: 'Updated', value: `${dateTime(row.updated_at)} (${ago(row.updated_at)})` },
              { label: 'Gainsight CX ID', value: <code className="font-mono text-[11px] break-all">{String(row.id)}</code> },
            ]}
          />
        </Card>
      </div>
      <Card title={<span className="flex items-center gap-2">Custom fields <Pill tone="violet">_c</Pill></span>}>
        <FieldGrid items={custom.map(item)} />
      </Card>
    </>
  );
}
