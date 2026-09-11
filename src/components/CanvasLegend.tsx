import { useMemo } from 'react';
import { legendFor } from '@/engine/legend';
import { useSessionStore } from '@/store/sessionStore';
import { stateColor, stateInk } from '@/theme/tokens';

/**
 * A key for the colours on the canvas, under the drawing.
 *
 * Paused — which is most of the time, because stepping is the point — the picture is a field of
 * coloured shapes with nothing to read them by. The narration explains the current step, not the
 * scheme, so a bar that went green four steps ago has no caption at all until this row exists.
 */
/**
 * Which mark a visited swatch carries. The mark on the canvas follows the shape being drawn — a
 * ring round a node, a hatch across a rectangle — so the key has to follow the page: a hatched
 * swatch over a page of ringed nodes would explain a mark that is not on screen.
 */
const HATCHED_KINDS = new Set(['array', 'grid', 'hash', 'composite']);

export function CanvasLegend() {
  const trace = useSessionStore((s) => s.trace);
  const entries = useMemo(() => (trace ? legendFor(trace) : []), [trace]);
  if (entries.length === 0) return null;
  const hatched = trace !== null && HATCHED_KINDS.has(trace.structure);
  return (
    <ul
      className="text-ink-muted flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-2.5 text-[11.5px]"
      data-testid="canvas-legend"
      aria-label="What the colours mean"
    >
      {entries.map(({ token, label }) => (
        <li key={token} className="flex items-center gap-2">
          <span
            className="relative h-2.5 w-2.5 shrink-0 rounded-[3px]"
            style={{
              background: stateColor(token),
              // The halo a visited node wears, at swatch size: a ring with the panel showing
              // through between it and the fill, so the shape survives when the hue does not.
              boxShadow:
                token === 'visited' && !hatched
                  ? `0 0 0 1.5px var(--color-surface-raised), 0 0 0 3px ${stateColor(token)}`
                  : undefined,
              overflow: token === 'visited' && !hatched ? undefined : 'hidden',
            }}
            data-testid={
              token === 'visited'
                ? hatched
                  ? 'legend-visited-hatch'
                  : 'legend-visited-halo'
                : undefined
            }
            aria-hidden="true"
          >
            {/* The swatch carries whatever mark the renderer draws, or the key explains a
                colour and leaves the cap on the bars unaccounted for. */}
            {token === 'visited' && hatched && (
              <span
                className="absolute inset-0"
                style={{
                  backgroundImage: `repeating-linear-gradient(45deg, transparent 0 2px, ${stateInk('visited')} 2px 3px)`,
                  opacity: 0.38,
                }}
              />
            )}
            {token === 'sorted' && (
              <span
                className="absolute inset-x-0 top-0 h-[3px]"
                style={{ background: stateInk('sorted'), opacity: 0.5 }}
                data-testid="legend-settled-cap"
              />
            )}
          </span>
          {label}
        </li>
      ))}
    </ul>
  );
}
