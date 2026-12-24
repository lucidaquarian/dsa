import type { CellRef, HighlightStyle } from '@/engine/trace';
import { stateColor, stateInk, type StateToken } from '@/theme/tokens';
import { VisitedHatch } from './marks';
import type { RendererProps } from './types';

const LABEL = 28;
const MAX_CELL = 56;
const MIN_CELL = 14;

const key = ([r, c]: CellRef) => `${r},${c}`;

/** Table of cells. Persistent color from snapshot highlights and path; transient arrows from a `dependency` event. */
export function GridRenderer({ snapshot, event, width, height }: RendererProps<'grid'>) {
  const { rows, cols } = snapshot;
  if (rows === 0 || cols === 0 || width <= 0 || height <= 0) {
    return <div className="text-ink-muted text-[15px]">Empty grid</div>;
  }
  const hasRowLabels = snapshot.rowLabels !== null;
  const hasColLabels = snapshot.colLabels !== null;
  const offsetX = hasRowLabels ? LABEL : 0;
  const offsetY = hasColLabels ? LABEL : 0;
  const cell = Math.max(
    MIN_CELL,
    Math.min(MAX_CELL, Math.floor((width - offsetX) / cols), Math.floor((height - offsetY) / rows)),
  );
  const gridW = cols * cell;
  const gridH = rows * cell;
  const styles = new Map<string, StateToken>();
  for (const h of snapshot.highlights) for (const c of h.cells) styles.set(key(c), h.style);
  // The reconstructed answer is the point of the table, so it wins over persistent highlights.
  for (const c of snapshot.path) styles.set(key(c), 'path');
  const transient = new Map<string, HighlightStyle>();
  if (event?.type === 'setCell') transient.set(key([event.row, event.col]), 'active');
  if (event?.type === 'dependency') {
    transient.set(key(event.target), 'active');
    for (const s of event.sources) transient.set(key(s), 'compare');
  }
  const center = ([r, c]: CellRef) => ({
    x: offsetX + c * cell + cell / 2,
    y: offsetY + r * cell + cell / 2,
  });
  const pointersByCell = new Map<string, string[]>();
  for (const [name, ref] of Object.entries(snapshot.pointers)) {
    const list = pointersByCell.get(key(ref)) ?? [];
    list.push(name);
    pointersByCell.set(key(ref), list);
  }
  const fontSize = cell >= 36 ? 13 : cell >= 24 ? 11 : 9;

  return (
    <div
      className="relative select-none"
      style={{ width: offsetX + gridW, height: offsetY + gridH }}
      data-testid="grid-renderer"
    >
      {hasColLabels &&
        snapshot.colLabels?.map((label, c) => (
          <div
            key={`c${c}`}
            className="text-ink-muted absolute text-center text-[11px] leading-none"
            style={{ left: offsetX + c * cell, width: cell, top: LABEL / 2 - 6 }}
          >
            {label}
          </div>
        ))}
      {hasRowLabels &&
        snapshot.rowLabels?.map((label, r) => (
          <div
            key={`r${r}`}
            className="text-ink-muted absolute text-right text-[11px] leading-none"
            style={{ left: 0, width: LABEL - 6, top: offsetY + r * cell + cell / 2 - 6 }}
          >
            {label}
          </div>
        ))}
      {snapshot.cells.map((row, r) =>
        row.map((value, c) => {
          const k = key([r, c]);
          const token: StateToken = transient.get(k) ?? styles.get(k) ?? 'default';
          const colored = token !== 'default';
          const names = pointersByCell.get(k);
          return (
            <div
              key={k}
              className="border-border absolute flex items-center justify-center border tabular-nums"
              data-testid="cell"
              data-state={token}
              style={{
                left: offsetX + c * cell,
                top: offsetY + r * cell,
                width: cell,
                height: cell,
                fontSize,
                background: colored ? stateColor(token) : 'var(--color-surface-alt)',
                color: colored ? stateInk(token) : 'var(--color-ink)',
                transition: 'background-color 150ms',
              }}
            >
              {token === 'visited' && <VisitedHatch />}
              {value === null ? '' : String(value)}
              {names && (
                <span
                  className="absolute top-0.5 right-0.5 text-[9px] font-semibold leading-none"
                  style={{ color: colored ? stateInk(token) : stateColor('pointer') }}
                >
                  {names.join(',')}
                </span>
              )}
            </div>
          );
        }),
      )}
      {event?.type === 'dependency' && (
        <svg
          className="pointer-events-none absolute inset-0"
          width={offsetX + gridW}
          height={offsetY + gridH}
        >
          <defs>
            <marker
              id="grid-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M0,0 L10,5 L0,10 z" fill={stateColor('compare')} />
            </marker>
          </defs>
          {event.sources.map((s, i) => {
            const a = center(s);
            const b = center(event.target);
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const trim = cell * 0.2;
            return (
              <line
                key={i}
                x1={a.x + (dx / len) * trim}
                y1={a.y + (dy / len) * trim}
                x2={b.x - (dx / len) * trim}
                y2={b.y - (dy / len) * trim}
                stroke={stateColor('compare')}
                strokeWidth={2}
                markerEnd="url(#grid-arrow)"
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}
