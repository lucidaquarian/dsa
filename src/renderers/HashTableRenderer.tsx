import { motion } from 'motion/react';
import type { HighlightStyle } from '@/engine/trace';
import { stateColor, stateInk, type StateToken } from '@/theme/tokens';
import { VisitedHatch } from './marks';
import type { RendererProps } from './types';

const LABEL_W = 40;
const MIN_ROW = 26;
const MAX_ROW = 44;
const MIN_CELL = 26;
const MAX_CELL = 64;
const PROBE_ROW = 26;
const POINTER_ROW = 22;

interface Styles {
  slots: Map<number, StateToken>;
  entries: Map<string, StateToken>;
}

function resolveStyles(
  snapshot: RendererProps<'hash'>['snapshot'],
  event: RendererProps<'hash'>['event'],
): Styles {
  const slots = new Map<number, StateToken>();
  const entries = new Map<string, StateToken>();
  for (const h of snapshot.highlights) for (const s of h.slots) slots.set(s, h.style);
  for (const h of snapshot.entryHighlights) for (const k of h.keys) entries.set(k, h.style);
  if (event?.type === 'insert') entries.set(event.key, 'active');
  if (event?.type === 'setValue') entries.set(event.key, 'active');
  if (event?.type === 'remove') slots.set(event.slot, 'error');
  if (event?.type === 'probe') {
    const last = event.slots[event.slots.length - 1];
    for (const s of event.slots) slots.set(s, s === last ? 'active' : 'compare');
  }
  return { slots, entries };
}

const entryText = (e: { key: string; value: number | string | null }) =>
  e.value === null ? e.key : `${e.key}: ${String(e.value)}`;

function Entry({
  text,
  token,
  entryKey,
  fontSize,
}: {
  text: string;
  token: StateToken;
  entryKey: string;
  fontSize: number;
}) {
  const filled = token !== 'default';
  return (
    <motion.div
      layout
      initial={false}
      data-testid="entry"
      data-key={entryKey}
      data-state={token}
      className="border-border rounded-[3px] border px-1.5 py-0.5 font-mono whitespace-nowrap"
      style={{
        fontSize,
        background: filled ? stateColor(token) : 'var(--color-surface)',
        color: filled ? stateInk(token) : 'var(--color-ink)',
        borderColor: filled ? stateColor(token) : undefined,
      }}
    >
      {text}
    </motion.div>
  );
}

function pointersBySlot(pointers: Record<string, number>): Map<number, string[]> {
  const map = new Map<number, string[]>();
  for (const [name, slot] of Object.entries(pointers)) {
    const list = map.get(slot) ?? [];
    list.push(name);
    map.set(slot, list);
  }
  return map;
}

/** Buckets with chains (chaining) or a flat row of slots with probe arrows and tombstones (open addressing). */
export function HashTableRenderer({ snapshot, event, width, height }: RendererProps<'hash'>) {
  if (snapshot.capacity === 0 || width <= 0 || height <= 0) {
    return <div className="text-ink-muted text-[15px]">Empty table</div>;
  }
  const { slots, entries } = resolveStyles(snapshot, event);
  const pointers = pointersBySlot(snapshot.pointers);
  const slotToken = (i: number): StateToken => slots.get(i) ?? 'default';
  const highlightStyle = (t: StateToken): t is HighlightStyle => t !== 'default' && t !== 'pointer';

  if (snapshot.mode === 'open') {
    const n = snapshot.capacity;
    const cell = Math.max(MIN_CELL, Math.min(MAX_CELL, Math.floor(width / n)));
    const rowW = n * cell;
    const fontSize = cell >= 40 ? 12 : 10;
    const probe = event?.type === 'probe' ? event.slots : [];
    return (
      <div
        className="relative select-none"
        style={{ width, height }}
        data-testid="hash-renderer"
        data-mode="open"
      >
        <div className="absolute overflow-x-auto" style={{ left: 0, top: 0, width, height }}>
          <svg width={rowW} height={PROBE_ROW} className="block" data-testid="probe-layer">
            <defs>
              <marker
                id="probe-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M0,0 L10,5 L0,10 z" fill={stateColor('active')} />
              </marker>
            </defs>
            {probe.slice(1).map((s, k) => {
              const from = (probe[k] ?? 0) * cell + cell / 2;
              const to = s * cell + cell / 2;
              const mid = (from + to) / 2;
              const lift = Math.min(PROBE_ROW - 4, 8 + Math.abs(to - from) / 6);
              return (
                <path
                  key={`${String(probe[k])}-${String(s)}-${String(k)}`}
                  data-testid="probe-arrow"
                  d={`M${from},${PROBE_ROW - 2} Q${mid},${PROBE_ROW - 2 - lift} ${to},${PROBE_ROW - 2}`}
                  fill="none"
                  stroke={stateColor('active')}
                  strokeWidth={1.5}
                  markerEnd="url(#probe-arrow)"
                />
              );
            })}
          </svg>
          <div className="flex" style={{ width: rowW }}>
            {snapshot.buckets.map((chain, i) => {
              const token = slotToken(i);
              const entry = chain[0];
              const entryToken = entry ? (entries.get(entry.key) ?? token) : token;
              const tomb = snapshot.tombstones[i] ?? false;
              const shown = entry ? entryToken : token;
              const filled = shown !== 'default';
              return (
                <div
                  key={i}
                  data-testid="slot"
                  data-slot={i}
                  data-state={shown}
                  data-tombstone={tomb ? 'true' : undefined}
                  className="border-border relative flex items-center justify-center border font-mono"
                  style={{
                    width: cell,
                    height: cell,
                    fontSize,
                    background: filled
                      ? stateColor(shown)
                      : tomb
                        ? 'var(--color-surface-alt)'
                        : 'var(--color-surface)',
                    color: filled
                      ? stateInk(shown)
                      : tomb
                        ? 'var(--color-ink-muted)'
                        : 'var(--color-ink)',
                  }}
                >
                  {shown === 'visited' && <VisitedHatch />}
                  {entry ? (
                    <motion.span layout initial={false} data-testid="entry" data-key={entry.key}>
                      {entryText(entry)}
                    </motion.span>
                  ) : tomb ? (
                    '✕'
                  ) : (
                    ''
                  )}
                </div>
              );
            })}
          </div>
          <div className="relative" style={{ width: rowW, height: POINTER_ROW + 12 }}>
            {snapshot.buckets.map((_, i) => (
              <div
                key={i}
                className="text-ink-muted absolute text-center text-[10px] tabular-nums"
                style={{ left: i * cell, width: cell, top: 0 }}
              >
                {i}
              </div>
            ))}
            {[...pointers].map(([slot, names]) => (
              <div
                key={slot}
                data-testid="pointer"
                className="absolute text-center text-[11px] font-semibold"
                style={{
                  left: slot * cell,
                  width: cell,
                  top: 12,
                  color: stateColor('pointer'),
                }}
              >
                {names.join(',')}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const rows = snapshot.capacity;
  const rowH = Math.max(MIN_ROW, Math.min(MAX_ROW, Math.floor(height / rows)));
  const fontSize = rowH >= 36 ? 12 : 10;
  return (
    <div
      className="relative select-none overflow-auto"
      style={{ width, height }}
      data-testid="hash-renderer"
      data-mode="chaining"
    >
      {snapshot.buckets.map((chain, i) => {
        const token = slotToken(i);
        const filled = token !== 'default';
        const names = pointers.get(i) ?? [];
        return (
          <div key={i} className="flex items-center gap-1" style={{ height: rowH }}>
            <div
              data-testid="slot"
              data-slot={i}
              data-state={token}
              className="border-border flex shrink-0 flex-col items-center justify-center rounded-[3px] border font-mono tabular-nums"
              style={{
                width: LABEL_W,
                height: rowH - 6,
                fontSize,
                background: filled ? stateColor(token) : 'var(--color-surface-alt)',
                color: filled ? stateInk(token) : 'var(--color-ink)',
              }}
            >
              <span>{i}</span>
              {names.length > 0 && (
                <span
                  data-testid="pointer"
                  className="text-[9px] leading-none font-semibold"
                  style={{ color: filled ? stateInk(token) : stateColor('pointer') }}
                >
                  {names.join(',')}
                </span>
              )}
            </div>
            {chain.map((e) => {
              const t = entries.get(e.key) ?? 'default';
              return (
                <div key={e.key} className="flex items-center gap-1">
                  <span className="text-ink-muted text-[10px]">→</span>
                  <Entry
                    text={entryText(e)}
                    token={highlightStyle(t) ? t : t === 'default' ? 'default' : 'active'}
                    entryKey={e.key}
                    fontSize={fontSize}
                  />
                </div>
              );
            })}
            {chain.length === 0 && <span className="text-ink-muted text-[10px]">∅</span>}
          </div>
        );
      })}
    </div>
  );
}
