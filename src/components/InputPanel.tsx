import { useState } from 'react';
import { generateGraph } from '@/algorithms/graphs/generate';
import { presetFor } from '@/algorithms/graphs/input';
import { createRng, randomSeed } from '@/engine/random';
import type {
  InputSchema,
  IntArrayField,
  IntField,
  SelectField,
  StringField,
  GraphField,
} from '@/engine/registry';
import { checkIntArray } from '@/engine/validate';
import { useSessionStore } from '@/store/sessionStore';

/** The session input as a record, or an empty record when it is not an object. */
export function asRecord(input: unknown): Record<string, unknown> {
  return typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
}

/**
 * Parses comma/space separated integers, then hands the result to the one checker the schema has.
 *
 * The constraints used to live here, and nowhere else — which is how a link came to be able to
 * carry an input twenty-five times larger than this box would accept. Parsing stays here, because
 * only the box has text to parse; what counts as legal is `engine/validate`'s answer.
 */
export function parseIntArray(
  text: string,
  field: IntArrayField,
): { values: number[] } | { error: string } {
  const parts = text
    .split(/[\s,]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  // Parsed one at a time so the message can name the part that is not a number, which the
  // checker cannot do: by the time it sees the list, `Number('x')` is already NaN.
  const values: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isInteger(n)) return { error: `"${p}" is not an integer.` };
    values.push(n);
  }
  const error = checkIntArray(field, values);
  return error === null ? { values } : { error };
}

function IntArrayInput({
  field,
  value,
  editing,
  commit,
}: {
  field: IntArrayField;
  value: number[];
  editing: boolean;
  commit: (value: unknown) => void;
}) {
  const setInput = useSessionStore((s) => s.setInput);
  const input = useSessionStore((s) => s.input);
  const [text, setText] = useState(value.join(', '));
  const [error, setError] = useState<string | null>(null);
  // The editor follows the session input, but in place: remounting it would drop the
  // keyboard focus of whoever is holding an arrow key on the size slider.
  const [seen, setSeen] = useState(value.join(','));
  if (seen !== value.join(',')) {
    setSeen(value.join(','));
    setText(value.join(', '));
    setError(null);
  }
  const size = value.length;

  const apply = () => {
    const parsed = parseIntArray(text, field);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    setError(null);
    // Not a commit when nothing changed. The editor is focused the moment the popover opens, so
    // moving to the size slider blurs it — and staging the text it was already showing would
    // light the "edited, not yet run" dot over an edit nobody made.
    if (parsed.values.join(',') !== value.join(',')) commit(parsed.values);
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
          className="range flex-1"
        />
        <span className="w-6 text-right tabular-nums">{size}</span>
      </label>
      {/*
        Closed, the values are a line of text rather than a box you could type in. The panel sits
        at the foot of the rail under the narration and the code, and a two-row textarea there
        read as the most important thing in the card by sheer area — on a page whose pitch is the
        sentence above it. Open, it is exactly the editor it was.
      */}
      {editing ? (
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
            // Focused on open, so Edit puts the caret where the button promised it would.
            autoFocus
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
            className="field p-2 font-mono text-xs"
          />
          {error && (
            <span role="alert" style={{ color: 'var(--color-state-error)' }}>
              {error}
            </span>
          )}
        </label>
      ) : (
        <p
          className="text-ink-muted font-mono text-[11px] leading-relaxed"
          data-testid="input-values"
        >
          {value.join(' ')}
        </p>
      )}
    </div>
  );
}

function IntInput({
  field,
  value,
  commit,
}: {
  field: IntField;
  value: number;
  commit: (value: unknown) => void;
}) {
  const [text, setText] = useState(String(value));
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(String(value));
    setError(null);
  }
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
    if (n !== value) commit(n);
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
        className="field w-28 p-2 font-mono text-xs"
      />
      {error && (
        <span role="alert" style={{ color: 'var(--color-state-error)' }}>
          {error}
        </span>
      )}
    </label>
  );
}

function StringInput({
  field,
  value,
  commit,
}: {
  field: StringField;
  value: string;
  commit: (value: unknown) => void;
}) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(value);
  }
  const apply = () => {
    const next = text.slice(0, field.maxLength);
    if (next !== value) commit(next);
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
        className="field p-2 font-mono text-xs"
      />
    </label>
  );
}

function GraphInput({ field, kind, size }: { field: GraphField; kind: string; size: number }) {
  const setInput = useSessionStore((s) => s.setInput);
  const input = useSessionStore((s) => s.input);
  const options = [...field.kinds, ...(field.presets ?? []).map((p) => `preset:${p}`)];
  const build = (nextKind: string, nextSize: number) => {
    const preset = nextKind.startsWith('preset:') ? presetFor(nextKind.slice(7), field) : undefined;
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
          className="field w-40 px-2 py-1.5 text-xs"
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
            className="range flex-1"
          />
          <span className="w-6 text-right tabular-nums">{size}</span>
        </label>
      )}
      <button
        type="button"
        onClick={() => {
          build(kind, size);
        }}
        className="btn w-fit"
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
        className="field w-36 px-2 py-1.5 text-xs"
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

/**
 * Where a typed value goes while the input is staged.
 *
 * Editing and running used to be one act: a value applied on blur and the drawing changed under
 * you, which is why an invalid one had to be explained by a line under the canvas — the only
 * place that knew the drawing and the box had come apart. Staged, the gap is said at the control
 * that caused it, and Run is the only commit.
 *
 * Only the typed fields stage. A size slider, a graph kind and a select cannot produce an illegal
 * value and their whole point is the feedback, so they still act at once.
 */
export interface InputStaging {
  /** Values typed but not yet run, by field key. */
  staged: Record<string, unknown>;
  stage: (key: string, value: unknown) => void;
}

export function InputPanel({ schema, staging }: { schema: InputSchema; staging?: InputStaging }) {
  const input = useSessionStore((s) => s.input);
  const setInput = useSessionStore((s) => s.setInput);
  const regenerate = useSessionStore((s) => s.regenerate);
  const record = asRecord(input);
  // In a popover the editor is why the popover was opened, so it is already open. In the rail it
  // was closed by default: a two-row textarea there read as the most important thing in the card
  // by sheer area, on a page whose pitch is the sentence above it.
  const [editing, setEditing] = useState(staging !== undefined);
  const hasValues = schema.fields.some((f) => f.kind === 'intArray');
  const commit = (key: string, value: unknown): void => {
    if (staging) staging.stage(key, value);
    else setInput({ ...record, [key]: value });
  };
  /** What a typed field shows: the staged value if there is one, else what ran. */
  const shown = (key: string): unknown =>
    staging !== undefined && key in staging.staged ? staging.staged[key] : record[key];
  return (
    <div className="flex flex-col gap-2.5">
      {staging === undefined && (
        <div className="flex items-center justify-between gap-2">
          <span className="panel-title">Input</span>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={regenerate} className="btn" title="New random input (R)">
              Randomize
            </button>
            {hasValues && (
              <button
                type="button"
                className="btn"
                aria-expanded={editing}
                onClick={() => {
                  setEditing((v) => !v);
                }}
              >
                {editing ? 'Done' : 'Edit'}
              </button>
            )}
          </div>
        </div>
      )}
      {schema.fields.map((field) => {
        if (field.kind === 'intArray') {
          const raw = shown(field.key);
          const values = Array.isArray(raw)
            ? raw.filter((v): v is number => typeof v === 'number')
            : [];
          return (
            <IntArrayInput
              key={field.key}
              field={field}
              value={values}
              editing={editing}
              commit={(v) => {
                commit(field.key, v);
              }}
            />
          );
        }
        if (field.kind === 'string') {
          const raw = shown(field.key);
          const value = typeof raw === 'string' ? raw : field.default;
          return (
            <StringInput
              key={field.key}
              field={field}
              value={value}
              commit={(v) => {
                commit(field.key, v);
              }}
            />
          );
        }
        if (field.kind === 'graph') {
          const kindRaw = record[`${field.key}Kind`];
          const kind = typeof kindRaw === 'string' ? kindRaw : (field.kinds[0] ?? 'connected');
          const sizeRaw = record[`${field.key}Size`];
          const size = typeof sizeRaw === 'number' ? sizeRaw : field.size.default;
          return <GraphInput key={field.key} field={field} kind={kind} size={size} />;
        }
        if (field.kind === 'select') {
          const raw = record[field.key];
          const value =
            typeof raw === 'string' && field.options.includes(raw) ? raw : field.default;
          return <SelectInput key={field.key} field={field} value={value} />;
        }
        if (field.kind === 'int') {
          const raw = shown(field.key);
          const value = typeof raw === 'number' ? raw : field.default;
          return (
            <IntInput
              key={field.key}
              field={field}
              value={value}
              commit={(v) => {
                commit(field.key, v);
              }}
            />
          );
        }
        return null;
      })}
    </div>
  );
}
