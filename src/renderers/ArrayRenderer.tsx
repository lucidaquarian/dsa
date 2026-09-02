import { motion } from 'motion/react';
import type { CSSProperties } from 'react';
import type { HighlightStyle } from '@/engine/trace';
import { stateColor, type StateToken } from '@/theme/tokens';
import type { RendererProps } from './types';

const RANGE_ROW = 22;
const VALUE_ROW = 18;
const POINTER_ROW = 22;
const AUX_ROW = 44;
const GAP_RATIO = 0.18;

function transientStyles(event: RendererProps<'array'>['event']): Map<number, HighlightStyle> {
  const map = new Map<number, HighlightStyle>();
  if (!event) return map;
  if (event.type === 'compare' || event.type === 'swap') {
    for (const i of event.indices) map.set(i, event.type);
  } else if (event.type === 'set') {
    map.set(event.index, 'active');
  }
  return map;
}

function persistentStyles(
  snapshot: RendererProps<'array'>['snapshot'],
): Map<number, HighlightStyle> {
  const map = new Map<number, HighlightStyle>();
  for (const i of snapshot.sorted) map.set(i, 'sorted');
  for (const h of snapshot.highlights) for (const i of h.indices) map.set(i, h.style);
  return map;
}

/** Bars keyed by element id so swaps animate as movement. */
export function ArrayRenderer({ snapshot, event, width, height }: RendererProps<'array'>) {
  const n = snapshot.elements.length;
  if (n === 0 || width <= 0 || height <= 0) {
    return <div className="text-ink-muted text-sm">Empty array</div>;
  }
  const hasAux = snapshot.aux !== null;
  const barsTop = RANGE_ROW;
  const barsHeight = Math.max(
    24,
    height - RANGE_ROW - VALUE_ROW - POINTER_ROW - (hasAux ? AUX_ROW : 0),
  );
  const slot = width / n;
  const gap = slot * GAP_RATIO;
  const barWidth = Math.max(2, slot - gap);
  const max = Math.max(1, ...snapshot.elements.map((e) => Math.abs(e.value)));
  const transient = transientStyles(event);
  const persistent = persistentStyles(snapshot);
  const showValues = barWidth >= 14;
  const pointersByIndex = new Map<number, string[]>();
  for (const [name, index] of Object.entries(snapshot.pointers)) {
    const list = pointersByIndex.get(index) ?? [];
    list.push(name);
    pointersByIndex.set(index, list);
  }

  return (
    <div className="relative select-none" style={{ width, height }} data-testid="array-renderer">
      {Object.entries(snapshot.ranges).map(([name, [from, to]]) => (
        <div
          key={name}
          className="absolute border-t-2 border-l-2 border-r-2 text-[11px] leading-none"
          style={{
            left: from * slot + gap / 2,
            width: (to - from + 1) * slot - gap,
            top: 4,
            height: RANGE_ROW - 8,
            borderColor: stateColor('active'),
            color: stateColor('active'),
          }}
        >
          <span className="absolute -top-0.5 left-1 bg-surface px-1">{name}</span>
        </div>
      ))}

      {snapshot.elements.map((el, i) => {
        const token: StateToken = transient.get(i) ?? persistent.get(i) ?? 'default';
        const h = Math.max(3, (Math.abs(el.value) / max) * barsHeight);
        const style: CSSProperties = {
          position: 'absolute',
          left: i * slot + gap / 2,
          width: barWidth,
          top: barsTop + (barsHeight - h),
          height: h,
          background: stateColor(token),
          borderRadius: 3,
          transition: 'background-color 150ms, height 200ms, top 200ms',
        };
        return (
          <motion.div
            key={el.id}
            layout
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            style={style}
            data-testid="bar"
            data-state={token}
          >
            {showValues && (
              <span
                className="absolute left-0 right-0 text-center text-[11px] tabular-nums"
                style={{ top: h + 2, color: 'var(--color-ink)' }}
              >
                {el.value}
              </span>
            )}
          </motion.div>
        );
      })}

      {[...pointersByIndex.entries()].map(([index, names]) => (
        <div
          key={index}
          className="absolute text-center text-[11px] font-semibold leading-tight"
          style={{
            left: index * slot,
            width: slot,
            top: barsTop + barsHeight + VALUE_ROW,
            color: stateColor('pointer'),
          }}
        >
          <div>▲</div>
          <div>{names.join(',')}</div>
        </div>
      ))}

      {hasAux && snapshot.aux && (
        <div
          className="absolute left-0 right-0 flex items-center gap-1 text-[11px]"
          style={{ top: height - AUX_ROW + 8 }}
        >
          <span className="text-ink-muted mr-1">aux</span>
          {snapshot.aux.map((v, i) => (
            <span
              key={i}
              className="border-border rounded border px-1 tabular-nums"
              style={{ minWidth: Math.max(18, barWidth) }}
            >
              {v}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
