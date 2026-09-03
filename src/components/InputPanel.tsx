import { useState } from 'react';
import { generateGraph, PRESETS } from '@/algorithms/graphs/generate';
import { createRng, randomSeed } from '@/engine/random';
import type {
  InputSchema,
  IntArrayField,
  IntField,
  SelectField,
  StringField,
  GraphField,
} from '@/engine/registry';
import { useSessionStore } from '@/store/sessionStore';

/** The session input as a record, or an empty record when it is not an object. */
export function asRecord(input: unknown): Record<string, unknown> {
  return typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
}

/** Parses comma/space separated integers against every constraint on the field. */
export function parseIntArray(
  text: string,
  field: IntArrayField,
): { values: number[] } | { error: string } {
  const parts = text
    .split(/[\s,]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < field.size.min || parts.length > field.size.max) {
    return { error: `Enter between ${field.size.min} and ${field.size.max} values.` };
  }
  const [lo, hi] = field.range;
  const values: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isInteger(n)) return { error: `"${p}" is not an integer.` };
    if (n < lo || n > hi) return { error: `${n} is outside the allowed range ${lo} to ${hi}.` };
    values.push(n);
  }
  if (field.distinct && new Set(values).size !== values.length) {
    return { error: 'Values must be distinct.' };
  }
  if (field.sorted && values.some((v, i) => i > 0 && v < (values[i - 1] ?? v))) {
    return { error: 'Values must be in ascending order.' };
  }
  return { values };
}

function IntArrayInput({ field, value }: { field: IntArrayField; value: number[] }) {
  const setInput = useSessionStore((s) => s.setInput);
  const input = useSessionStore((s) => s.input);
  const [text, setText] = useState(value.join(', '));
  const [error, setError] = useState<string | null>(null);
  const size = value.length;

  const apply = () => {
    const parsed = parseIntArray(text, field);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    setError(null);
    setInput({ ...asRecord(input), [field.key]: parsed.values });
  };

  const resize = (n: number) => {
    const rng = createRng(randomSeed());
    let values = Array.from({ length: n }, () => rng.int(field.range[0], field.range[1]));
    if (field.distinct) {
      const pool = Array.from(
        { length: field.range[1] - field.range[0] + 1 },
        (_, i) => field.range[0] + i,
      );
      values = rng.shuffle(pool).slice(0, n);
    }
    if (field.sorted) values.sort((a, b) => a - b);
    setInput({ ...asRecord(input), [field.key]: values });
  };

  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-xs">
        <span className="text-ink-muted w-10">Size</span>
        <input
          type="range"
          aria-label={`${field.label} size`}
          min={field.size.min}
          max={field.size.max}
          value={size}
          onChange={(e) => {
            resize(Number(e.target.value));
          }}
          className="flex-1 accent-(--color-state-pointer)"
        />
        <span className="w-6 text-right tabular-nums">{size}</span>
      </label>
      <label className="flex flex-col gap-1 text-xs">
        <span className="text-ink-muted">
          {field.label}{' '}
          <span>
            ({field.range[0]}–{field.range[1]}
            {field.distinct ? ', distinct' : ''}
            {field.sorted ? ', ascending' : ''})
          </span>
        </span>
        <textarea
          aria-label={field.label}
          value={text}
          rows={2}
          onChange={(e) => {
            setText(e.target.value);
          }}
          onBlur={apply}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              apply();
            }
          }}
          className="border-border bg-surface-alt rounded-md border p-2 font-mono text-xs"
        />
        {error && (
          <span role="alert" style={{ color: 'var(--color-state-error)' }}>
            {error}
          </span>
        )}
      </label>
    </div>
  );
}

function IntInput({ field, value }: { field: IntField; value: number }) {
  const setInput = useSessionStore((s) => s.setInput);
  const input = useSessionStore((s) => s.input);
  const [text, setText] = useState(String(value));
  const [error, setError] = useState<string | null>(null);
  const [lo, hi] = field.range;

  const apply = () => {
    const n = Number(text.trim());
    if (text.trim() === '' || !Number.isInteger(n)) {
      setError(`"${text}" is not an integer.`);
      return;
    }
    if (n < lo || n > hi) {
      setError(`${n} is outside the allowed range ${lo} to ${hi}.`);
      return;
    }
    setError(null);
    if (n !== value) setInput({ ...asRecord(input), [field.key]: n });
  };

  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-ink-muted">
        {field.label}{' '}
        <span>
          ({lo}–{hi})
        </span>
      </span>
      <input
        type="number"
        aria-label={field.label}
        value={text}
        min={lo}
        max={hi}
        onChange={(e) => {
          setText(e.target.value);
        }}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            apply();
          }
        }}
        className="border-border bg-surface-alt w-28 rounded-md border p-2 font-mono text-xs"
      />
      {error && (
        <span role="alert" style={{ color: 'var(--color-state-error)' }}>
          {error}
        </span>
      )}
    </label>
  );
}

function StringInput({ field, value }: { field: StringField; value: string }) {
  const setInput = useSessionStore((s) => s.setInput);
  const input = useSessionStore((s) => s.input);
  const [text, setText] = useState(value);
  const apply = () => {
    const next = text.slice(0, field.maxLength);
    if (next !== value) setInput({ ...asRecord(input), [field.key]: next });
  };
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-ink-muted">
        {field.label} <span>(up to {field.maxLength} characters)</span>
      </span>
      <textarea
        aria-label={field.label}
        value={text}
        rows={2}
        maxLength={field.maxLength}
        onChange={(e) => {
          setText(e.target.value);
        }}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            apply();
          }
        }}
        className="border-border bg-surface-alt rounded-md border p-2 font-mono text-xs"
      />
    </label>
  );
}

function GraphInput({ field, kind, size }: { field: GraphField; kind: string; size: number }) {
  const setInput = useSessionStore((s) => s.setInput);
  const input = useSessionStore((s) => s.input);
  const options = [...field.kinds, ...(field.presets ?? []).map((p) => `preset:${p}`)];
  const build = (nextKind: string, nextSize: number) => {
    const preset = nextKind.startsWith('preset:') ? PRESETS[nextKind.slice(7)] : undefined;
    const known = field.kinds.find((k) => k === nextKind) ?? field.kinds[0] ?? 'connected';
    const graph =
      preset ??
      generateGraph(known, randomSeed(), nextSize, {
        directed: field.directed,
        weighted: field.weighted,
        weightRange: field.weightRange,
      });
    setInput({
      ...asRecord(input),
      [field.key]: graph,
      [`${field.key}Kind`]: nextKind,
      [`${field.key}Size`]: nextSize,
    });
  };
  const isPreset = kind.startsWith('preset:');
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-xs">
        <span className="text-ink-muted">{field.label}</span>
        <select
          aria-label={field.label}
          value={kind}
          onChange={(e) => {
            build(e.target.value, size);
          }}
          className="border-border bg-surface-alt w-40 rounded-md border px-2 py-1.5 text-xs"
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {o.startsWith('preset:') ? `preset ${o.slice(7)}` : o}
            </option>
          ))}
        </select>
      </label>
      {!isPreset && (
        <label className="flex items-center gap-2 text-xs">
          <span className="text-ink-muted w-10">Nodes</span>
          <input
            type="range"
            aria-label={`${field.label} size`}
            min={field.size.min}
            max={field.size.max}
            value={size}
            onChange={(e) => {
              build(kind, Number(e.target.value));
            }}
            className="flex-1 accent-(--color-state-pointer)"
          />
          <span className="w-6 text-right tabular-nums">{size}</span>
        </label>
      )}
      <button
        type="button"
        onClick={() => {
          build(kind, size);
        }}
        className="border-border bg-surface-alt hover:bg-border w-fit rounded-md border px-2 py-1 text-xs"
      >
        New graph
      </button>
    </div>
  );
}

function SelectInput({ field, value }: { field: SelectField; value: string }) {
  const setInput = useSessionStore((s) => s.setInput);
  const input = useSessionStore((s) => s.input);
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-ink-muted">{field.label}</span>
      <select
        aria-label={field.label}
        value={value}
        onChange={(e) => {
          setInput({ ...asRecord(input), [field.key]: e.target.value });
        }}
        className="border-border bg-surface-alt w-36 rounded-md border px-2 py-1.5 text-xs"
      >
        {field.options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

export function InputPanel({ schema }: { schema: InputSchema }) {
  const input = useSessionStore((s) => s.input);
  const seed = useSessionStore((s) => s.seed);
  const regenerate = useSessionStore((s) => s.regenerate);
  const record = asRecord(input);
  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide">Input</span>
        <button
          type="button"
          onClick={regenerate}
          className="border-border bg-surface-alt hover:bg-border rounded-md border px-2 py-1 text-xs"
          title="New random input (R)"
        >
          Randomize
        </button>
      </div>
      {schema.fields.map((field) => {
        if (field.kind === 'intArray') {
          const raw = record[field.key];
          const values = Array.isArray(raw)
            ? raw.filter((v): v is number => typeof v === 'number')
            : [];
          // Keyed by seed and content so the editor resets on any select/regenerate, even when
          // the new values happen to equal the old ones, and whenever the input changes elsewhere.
          return (
            <IntArrayInput
              key={`${seed}:${field.key}:${values.join(',')}`}
              field={field}
              value={values}
            />
          );
        }
        if (field.kind === 'string') {
          const raw = record[field.key];
          const value = typeof raw === 'string' ? raw : field.default;
          return <StringInput key={`${seed}:${field.key}:${value}`} field={field} value={value} />;
        }
        if (field.kind === 'graph') {
          const kindRaw = record[`${field.key}Kind`];
          const kind = typeof kindRaw === 'string' ? kindRaw : (field.kinds[0] ?? 'connected');
          const sizeRaw = record[`${field.key}Size`];
          const size = typeof sizeRaw === 'number' ? sizeRaw : field.size.default;
          return (
            <GraphInput
              key={`${seed}:${field.key}:${kind}:${size}`}
              field={field}
              kind={kind}
              size={size}
            />
          );
        }
        if (field.kind === 'select') {
          const raw = record[field.key];
          const value =
            typeof raw === 'string' && field.options.includes(raw) ? raw : field.default;
          return <SelectInput key={`${seed}:${field.key}`} field={field} value={value} />;
        }
        if (field.kind === 'int') {
          const raw = record[field.key];
          const value = typeof raw === 'number' ? raw : field.default;
          return <IntInput key={`${seed}:${field.key}:${value}`} field={field} value={value} />;
        }
        return null;
      })}
    </div>
  );
}
