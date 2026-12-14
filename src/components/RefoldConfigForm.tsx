'use client';

import { useMemo, useState, useTransition } from 'react';
import { saveIntegrationConfig } from '@/app/actions';
import type { ConfigOption, ProjectConfigField } from '@/lib/refold';
import { cx } from './ui';

type MapRow = { lhs: string; rhs: string };

const isMap = (f: ProjectConfigField) => f.field_type === 'map_v2' || f.field_type === 'map';
const isSelect = (f: ProjectConfigField) => f.field_type === 'select' || f.field_type === 'options';

/**
 * map_v2 values: the Refold portal stores them as {"<source field>": "<target field>"}.
 * Older values may be an array of {lhs, rhs}, or keyed objects {"subject": {lhs, rhs}}.
 */
function asRows(v: unknown): MapRow[] {
  const entries: [string, unknown][] = Array.isArray(v) ? v.map((r, i) => [String(i), r]) : v && typeof v === 'object' ? Object.entries(v as Record<string, unknown>) : [];
  return entries.map(([k, r]) =>
    r && typeof r === 'object'
      ? { lhs: String((r as MapRow).lhs ?? (Array.isArray(v) ? '' : k)), rhs: String((r as MapRow).rhs ?? '') }
      : { lhs: k, rhs: String(r ?? '') },
  );
}

/** Rows → the portal's form, {source: target}. One row per source field. */
function toMapValue(rows: MapRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rows) if (r.lhs && r.rhs) out[r.lhs] = r.rhs;
  return out;
}

function initialValue(f: ProjectConfigField): unknown {
  if (isMap(f)) return asRows(f.value);
  if (isSelect(f) && f.multiple) return Array.isArray(f.value) ? f.value.map(String) : [];
  return f.value ?? '';
}

const hasDupSource = (rows: MapRow[]) => rows.some((r, i) => r.lhs && rows.findIndex((x) => x.lhs === r.lhs) !== i);

const label = (opts: ConfigOption[] | undefined, value: string) => opts?.find((o) => o.value === value)?.name ?? value;

/**
 * Renders a Refold project config (fields as Refold defines them, options from their data sources)
 * and saves it back to Refold. Nothing here is stored in Gainsight CX.
 */
export function RefoldConfigForm({ app, fields, errors }: { app: 'zendesk' | 'hubspot'; fields: ProjectConfigField[]; errors?: { id: string; name: string; error: { message: string } }[] }) {
  const visible = fields.filter((f) => !f.hidden);
  const initial = useMemo(() => Object.fromEntries(visible.map((f) => [f.id, initialValue(f)])), [visible]);
  const [values, setValues] = useState<Record<string, unknown>>(initial);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  const set = (id: string, v: unknown) => {
    setMessage(null);
    setValues((s) => ({ ...s, [id]: v }));
  };
  const dupSources = visible.filter((f) => isMap(f) && hasDupSource(values[f.id] as MapRow[]));
  const missing = visible.filter((f) => f.required && (values[f.id] === '' || values[f.id] == null || (Array.isArray(values[f.id]) && !(values[f.id] as unknown[]).length)));

  const save = () =>
    start(async () => {
      const changes = Object.fromEntries(
        visible.map((f) => {
          const v = values[f.id];
          if (isMap(f)) return [f.id, toMapValue(v as MapRow[])];
          return [f.id, v === '' ? null : v];
        }),
      );
      const r = await saveIntegrationConfig(app, changes);
      setMessage({ ok: r.ok, text: r.message });
    });

  if (!visible.length) return <p className="text-sm text-muted">This Refold project has no settings yet.</p>;

  const simple = visible.filter((f) => !isMap(f));
  const maps = visible.filter(isMap);
  const fieldErr = (id: string) => errors?.find((e) => e.id === id)?.error?.message;

  return (
    <div className="space-y-5">
      {simple.length > 0 && (
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-line p-4 md:grid-cols-3">
          {simple.map((f) => (
            <div key={f.id} className={cx(isSelect(f) && f.multiple && 'md:col-span-1')}>
              <label className="flex items-center gap-1 text-xs font-medium text-muted" htmlFor={`cfg-${f.id}`}>
                {f.name}
                {f.required && <span className="text-bad">*</span>}
              </label>
              <div className="mt-2">
                <SimpleInput f={f} value={values[f.id]} onChange={(v) => set(f.id, v)} />
              </div>
              {f.help_text && <p className="mt-1.5 text-[11px] leading-snug text-muted">{f.help_text}</p>}
              {fieldErr(f.id) && <p className="mt-1 text-[11px] text-bad">{fieldErr(f.id)}</p>}
            </div>
          ))}
        </div>
      )}

      {maps.map((f) => (
        <MapEditor key={f.id} f={f} rows={values[f.id] as MapRow[]} onChange={(rows) => set(f.id, rows)} error={fieldErr(f.id)} />
      ))}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {missing.length > 0 && <span className="text-xs text-bad">Required: {missing.map((f) => f.name).join(', ')}</span>}
        {dupSources.length > 0 && <span className="text-xs text-bad">Each source field can be mapped once: fix {dupSources.map((f) => f.name).join(', ')}.</span>}
        {message && <span className={cx('text-sm', message.ok ? 'text-good' : 'text-bad')}>{message.text}</span>}
        {dirty && (
          <button type="button" onClick={() => setValues(initial)} disabled={pending} className="rounded-md px-3 py-2 text-sm font-medium text-muted hover:text-ink">
            Discard
          </button>
        )}
        <button
          type="button"
          onClick={save}
          disabled={pending || !dirty || missing.length > 0 || dupSources.length > 0}
          className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-40"
        >
          {pending ? 'Saving…' : 'Save configuration'}
        </button>
      </div>
    </div>
  );
}

function SimpleInput({ f, value, onChange }: { f: ProjectConfigField; value: unknown; onChange: (v: unknown) => void }) {
  const input = 'w-full rounded-md border border-line bg-white px-2.5 py-1.5 text-sm';
  if (isSelect(f) && f.multiple) {
    const sel = (value as string[]) ?? [];
    return (
      <div className="flex flex-wrap gap-1.5">
        {(f.options ?? []).map((o) => {
          const on = sel.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => onChange(on ? sel.filter((x) => x !== o.value) : [...sel, o.value])}
              className={cx('rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset', on ? 'bg-brand-soft text-brand ring-brand/30' : 'bg-white text-muted ring-line hover:text-ink')}
            >
              {o.name ?? o.value}
            </button>
          );
        })}
      </div>
    );
  }
  if (isSelect(f)) {
    return (
      <select id={`cfg-${f.id}`} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} className={input}>
        <option value="">{f.required ? 'Choose…' : 'Not set'}</option>
        {(f.options ?? []).map((o) => (
          <option key={o.value} value={o.value}>
            {o.name ?? o.value}
          </option>
        ))}
      </select>
    );
  }
  if (f.field_type === 'boolean') {
    return <input id={`cfg-${f.id}`} type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4" />;
  }
  const type = f.field_type === 'date' ? 'date' : f.field_type === 'number' ? 'number' : f.field_type === 'email' ? 'email' : f.field_type === 'url' ? 'url' : 'text';
  return (
    <input
      id={`cfg-${f.id}`}
      type={type}
      value={String(value ?? '')}
      placeholder={f.placeholder}
      onChange={(e) => onChange(type === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value)}
      className={input}
    />
  );
}

function SidePicker({ side, value, onChange, placeholder }: { side?: { options?: ConfigOption[]; type?: string }; value: string; onChange: (v: string) => void; placeholder: string }) {
  const opts = side?.options ?? [];
  const cls = 'w-full rounded-md border border-line bg-white px-2 py-1.5 text-sm';
  if (!opts.length) return <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cls} />;
  const known = !value || opts.some((o) => o.value === value);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={cls}>
      <option value="">{placeholder}</option>
      {!known && <option value={value}>{value} (not in list)</option>}
      {opts.map((o) => (
        <option key={o.value} value={o.value}>
          {o.name ?? o.value}
        </option>
      ))}
    </select>
  );
}

function MapEditor({ f, rows, onChange, error }: { f: ProjectConfigField; rows: MapRow[]; onChange: (r: MapRow[]) => void; error?: string }) {
  const lhs = f.mapping?.lhs;
  const rhs = f.mapping?.rhs;
  const update = (i: number, patch: Partial<MapRow>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const dupTargets = new Set(rows.map((r) => r.rhs).filter((v, i, a) => v && a.indexOf(v) !== i));
  const dupSources = new Set(rows.map((r) => r.lhs).filter((v, i, a) => v && a.indexOf(v) !== i));

  return (
    <div>
      <div className="mb-2 flex items-end justify-between gap-3">
        <div>
          <div className="text-sm font-semibold">{f.name}</div>
          {f.help_text && <div className="text-xs text-muted">{f.help_text}</div>}
        </div>
        <span className="shrink-0 text-xs text-muted">{rows.filter((r) => r.lhs && r.rhs).length} mapped</span>
      </div>
      <div className="overflow-hidden rounded-xl border border-line">
        {/* Fixed layout: both sides get equal width whatever their option labels' lengths. */}
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-line bg-canvas/60 text-left text-[11px] uppercase tracking-wide text-muted">
              <th className="px-4 py-2 font-semibold">{lhs?.name ?? 'Source'}</th>
              <th className="w-10" />
              <th className="px-4 py-2 font-semibold">{rhs?.name ?? 'Destination'}</th>
              <th className="w-12" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="px-3 py-1.5">
                  <SidePicker side={lhs} value={r.lhs} onChange={(v) => update(i, { lhs: v })} placeholder="Choose a field…" />
                  {dupSources.has(r.lhs) && <div className="mt-1 text-[11px] text-bad">{label(lhs?.options, r.lhs)} is already mapped above.</div>}
                </td>
                <td className="text-center text-slate-400">→</td>
                <td className="px-3 py-1.5">
                  <SidePicker side={rhs} value={r.rhs} onChange={(v) => update(i, { rhs: v })} placeholder="Choose a field…" />
                  {dupTargets.has(r.rhs) && <div className="mt-1 text-[11px] text-warn">{label(rhs?.options, r.rhs)} is mapped more than once.</div>}
                </td>
                <td className="pr-3 text-right">
                  <button
                    type="button"
                    onClick={() => onChange(rows.filter((_, k) => k !== i))}
                    aria-label="Remove mapping"
                    title="Remove mapping"
                    className="rounded-md p-1 text-muted hover:bg-bad-soft hover:text-bad"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-sm text-muted">
                  No fields mapped yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="border-t border-line bg-canvas/40 px-4 py-2">
          <button type="button" onClick={() => onChange([...rows, { lhs: '', rhs: '' }])} className="text-sm font-medium text-brand hover:underline">
            + Add mapping
          </button>
        </div>
      </div>
      {error && <p className="mt-1 text-[11px] text-bad">{error}</p>}
    </div>
  );
}
