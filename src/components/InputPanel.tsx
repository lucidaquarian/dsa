import { useState } from 'react';
import { createRng } from '@/engine/random';
import type { InputSchema, IntArrayField } from '@/engine/registry';
import { useSessionStore } from '@/store/sessionStore';

function parseValues(text: string, field: IntArrayField): { values: number[] } | { error: string } {
  const parts = text
    .split(/[\s,]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < field.size.min || parts.length > field.size.max) {
    return { error: `Enter between ${field.size.min} and ${field.size.max} values.` };
  }
  const values: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isInteger(n)) return { error: `"${p}" is not an integer.` };
    values.push(n);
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
    const parsed = parseValues(text, field);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    setError(null);
    setInput({ ...(input as object), [field.key]: parsed.values });
  };

  const resize = (n: number) => {
    const rng = createRng(Date.now() >>> 0);
    const values = Array.from({ length: n }, () => rng.int(field.range[0], field.range[1]));
    setInput({ ...(input as object), [field.key]: values });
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
        <span className="text-ink-muted">{field.label}</span>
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
        {error && <span style={{ color: 'var(--color-state-error)' }}>{error}</span>}
      </label>
    </div>
  );
}

export function InputPanel({ schema }: { schema: InputSchema }) {
  const input = useSessionStore((s) => s.input);
  const regenerate = useSessionStore((s) => s.regenerate);
  const record = (input ?? {}) as Record<string, unknown>;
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
          const values = Array.isArray(raw) ? (raw as number[]) : [];
          // Keyed by content so the editor resets whenever the input changes elsewhere.
          return (
            <IntArrayInput key={`${field.key}:${values.join(',')}`} field={field} value={values} />
          );
        }
        return (
          <div key={field.key} className="text-ink-muted text-xs">
            {field.label}: unsupported field kind "{field.kind}"
          </div>
        );
      })}
    </div>
  );
}
