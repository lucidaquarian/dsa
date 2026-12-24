import type { AuxiliaryState } from '@/engine/trace';
import { stateColor, stateInk } from '@/theme/tokens';

function isTextCursor(state: unknown): state is { text: string; index: number } {
  return (
    typeof state === 'object' &&
    state !== null &&
    typeof (state as { text?: unknown }).text === 'string' &&
    typeof (state as { index?: unknown }).index === 'number'
  );
}

function Cells({ values }: { values: unknown[] }) {
  if (values.length === 0) return <span className="text-ink-muted">(empty)</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {values.map((v, i) => (
        <span
          key={i}
          className="border-border bg-surface-alt rounded-[3px] border px-1.5 py-px font-mono text-[11px] tabular-nums"
        >
          {String(v)}
        </span>
      ))}
    </span>
  );
}

function TextCursor({ text, index }: { text: string; index: number }) {
  const chars = Array.from(text);
  return (
    <span className="flex flex-wrap gap-0.5">
      {chars.map((ch, i) => {
        const active = i === index;
        const done = i < index;
        return (
          <span
            key={i}
            className="inline-flex h-6 w-5 items-center justify-center rounded-[3px] border font-mono"
            style={{
              borderColor: active ? stateColor('active') : 'var(--color-border)',
              background: active
                ? stateColor('active')
                : done
                  ? 'var(--color-state-muted)'
                  : 'var(--color-surface-alt)',
              color: active ? stateInk('active') : 'var(--color-ink)',
            }}
          >
            {ch}
          </span>
        );
      })}
    </span>
  );
}

function Value({ state }: { state: unknown }) {
  if (Array.isArray(state)) return <Cells values={state} />;
  if (isTextCursor(state)) return <TextCursor text={state.text} index={state.index} />;
  if (typeof state === 'object' && state !== null) {
    return (
      <span className="flex flex-wrap gap-x-3 gap-y-1">
        {Object.entries(state as Record<string, unknown>).map(([k, v]) => (
          <span key={k}>
            <span className="text-ink-muted">{k} = </span>
            <span className="font-mono">{String(v)}</span>
          </span>
        ))}
      </span>
    );
  }
  return <span className="font-mono">{String(state)}</span>;
}

/** Renders the named side structures (queues, outputs, maps) carried by a snapshot. */
export function AuxiliaryPanel({ auxiliary }: { auxiliary: Record<string, AuxiliaryState> }) {
  const entries = Object.entries(auxiliary);
  if (entries.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5 text-[13px]" data-testid="auxiliary-panel">
      {entries.map(([name, aux]) => (
        <div key={name} className="flex items-start gap-2">
          <span className="text-ink-muted w-20 shrink-0 truncate pt-0.5 font-semibold" title={name}>
            {name}
          </span>
          <Value state={aux.state} />
        </div>
      ))}
    </div>
  );
}
