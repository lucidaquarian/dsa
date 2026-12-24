import { motion } from 'motion/react';
import type { CSSProperties } from 'react';
import type { HighlightStyle } from '@/engine/trace';
import { stateColor, stateInk, type StateToken } from '@/theme/tokens';
import { VisitedHatch } from './marks';
import type { RendererProps } from './types';

const RANGE_ROW = 22;
const VALUE_ROW = 18;
const POINTER_ROW = 22;
const AUX_ROW = 44;
const GAP_RATIO = 0.18;
/** The strip under the bars that carries a mark against whatever the current step touched. */
const MARK_ROW = 10;
/** How many bands the faint horizontal rules cut the chart into. */
const GRID_BANDS = 4;
/**
 * Rough width of one character of the 11px label on a region bracket, plus the padding the label
 * sits in. Deliberately an estimate: measuring text means a layout pass per region per frame, and
 * the only decision riding on it is whether to draw the label at all.
 */
const LABEL_CHAR = 5.8;
const LABEL_PADDING = 14;

/**
 * Whether a region's name fits inside its bracket.
 *
 * A bracket two slots wide with `sorted prefix` written over it used to wrap the label down the
 * chart, four words deep, straight across the bars — which is what a race lane looks like, since
 * every lane is a third of the width the algorithm page draws at. The bracket alone still says
 * where the region is, so a label that cannot fit is dropped rather than allowed to spill.
 */
export function labelFits(name: string, bracketWidth: number): boolean {
  return bracketWidth >= name.length * LABEL_CHAR + LABEL_PADDING;
}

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

const CHAR_ROW = 40;
const MIN_CHAR_ROW = 16;
const INDEX_ROW = 10;
const WINDOW_GAP = 14;

const glyph = (code: number): string => (code === 32 ? '␣' : String.fromCodePoint(code));

/** String mode: a row of character cells, an optional pattern window under it, pointers, and the aux row. */
function CharsRenderer({ snapshot, event, width, height }: RendererProps<'array'>) {
  const n = snapshot.elements.length;
  const transient = transientStyles(event);
  const persistent = persistentStyles(snapshot);
  const windowStyles = new Map<number, HighlightStyle>();
  for (const h of snapshot.windowHighlights)
    for (const i of h.indices) windowStyles.set(i, h.style);
  const slot = Math.min(44, width / n);
  const gap = Math.max(2, slot * 0.12);
  const cellW = slot - gap;
  // Rows: text cells, index labels, an optional window row, pointers, and an optional aux row.
  const fixed =
    RANGE_ROW +
    INDEX_ROW +
    POINTER_ROW +
    6 +
    (snapshot.window ? WINDOW_GAP : 0) +
    (snapshot.aux ? AUX_ROW : 0);
  const rows = snapshot.window ? 2 : 1;
  const cellH = Math.max(MIN_CHAR_ROW, Math.min(CHAR_ROW, cellW * 1.2, (height - fixed) / rows));
  const fontSize = cellW >= 30 && cellH >= 30 ? 16 : cellW >= 20 && cellH >= 20 ? 13 : 10;
  const textTop = RANGE_ROW;
  const windowTop = textTop + cellH + WINDOW_GAP;
  const pointerTop = (snapshot.window ? windowTop + cellH : textTop + cellH + INDEX_ROW) + 6;
  const pointersByIndex = new Map<number, string[]>();
  for (const [name, index] of Object.entries(snapshot.pointers)) {
    const list = pointersByIndex.get(index) ?? [];
    list.push(name);
    pointersByIndex.set(index, list);
  }
  const cell = (
    key: string,
    i: number,
    code: number,
    token: StateToken,
    top: number,
    testId: string,
  ) => {
    const filled = token !== 'default';
    return (
      <motion.div
        key={key}
        layout
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        data-testid={testId}
        data-state={token}
        className="absolute flex items-center justify-center rounded-[3px] border font-mono"
        style={{
          left: i * slot + gap / 2,
          width: cellW,
          top,
          height: cellH,
          fontSize,
          background: filled ? stateColor(token) : 'var(--color-surface)',
          borderColor: filled ? stateColor(token) : 'var(--color-border)',
          color: filled ? stateInk(token) : 'var(--color-ink)',
          transition: 'background-color 150ms',
        }}
      >
        {token === 'visited' && <VisitedHatch radius="0.25rem" />}
        {glyph(code)}
      </motion.div>
    );
  };
  return (
    <div
      className="relative select-none overflow-hidden"
      style={{ width, height }}
      data-testid="array-renderer"
      data-mode="chars"
    >
      {Object.entries(snapshot.ranges).map(([name, [from, to]]) => {
        const bracket = (to - from + 1) * slot - gap;
        return (
          <div
            key={name}
            className="absolute border-t-2 border-l-2 border-r-2 text-[11px] leading-none"
            style={{
              left: from * slot + gap / 2,
              width: bracket,
              top: 4,
              height: RANGE_ROW - 8,
              borderColor: stateColor('active'),
            }}
            title={name}
          >
            {labelFits(name, bracket) && (
              <span
                className="text-ink bg-surface absolute -top-0.5 left-1 px-1 whitespace-nowrap"
                data-testid="range-label"
              >
                {name}
              </span>
            )}
          </div>
        );
      })}
      {snapshot.elements.map((el, i) =>
        cell(
          el.id,
          i,
          el.value,
          transient.get(i) ?? persistent.get(i) ?? 'default',
          textTop,
          'char',
        ),
      )}
      {snapshot.elements.map((el, i) => (
        <div
          key={`${el.id}-idx`}
          className="text-ink-muted absolute text-center text-[9px] tabular-nums"
          style={{ left: i * slot, width: slot, top: textTop + cellH + 1 }}
        >
          {i}
        </div>
      ))}
      {snapshot.window?.values.map((code, j) =>
        cell(
          `w${j}`,
          snapshot.window ? snapshot.window.offset + j : j,
          code,
          windowStyles.get(j) ?? 'default',
          windowTop,
          'window-char',
        ),
      )}
      {[...pointersByIndex.entries()].map(([index, names]) => (
        <div
          key={index}
          data-testid="pointer"
          className="absolute text-center text-[11px] font-semibold leading-tight"
          style={{ left: index * slot, width: slot, top: pointerTop, color: stateColor('pointer') }}
        >
          <div>▲</div>
          <div>{names.join(',')}</div>
        </div>
      ))}
      {snapshot.aux && (
        <div
          className="absolute left-0 flex items-center gap-1 text-[11px]"
          style={{ top: pointerTop + POINTER_ROW + 4 }}
        >
          <span className="text-ink-muted mr-1">aux</span>
          {snapshot.aux.map((v, i) => (
            <span
              key={i}
              className="border-border rounded-[3px] border text-center tabular-nums"
              style={{ minWidth: cellW, marginRight: gap - 4 }}
            >
              {v}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Bars keyed by element id so swaps animate as movement. */
export function ArrayRenderer(props: RendererProps<'array'>) {
  const { snapshot, event, width, height } = props;
  const n = snapshot.elements.length;
  if (n === 0 || width <= 0 || height <= 0) {
    return <div className="text-ink-muted text-[15px]">Empty array</div>;
  }
  if (snapshot.mode === 'chars') return <CharsRenderer {...props} />;
  const hasAux = snapshot.aux !== null;
  const barsTop = RANGE_ROW;
  const barsHeight = Math.max(
    24,
    height - RANGE_ROW - MARK_ROW - VALUE_ROW - POINTER_ROW - (hasAux ? AUX_ROW : 0),
  );
  /** The foot of the chart, which the labels hang from whether or not the zero line is here. */
  const floor = barsTop + barsHeight;
  const slot = width / n;
  const gap = slot * GAP_RATIO;
  const barWidth = Math.max(2, slot - gap);
  /**
   * Bars are measured against a signed span, not a magnitude. Scaling by `Math.abs` drew -17 as
   * tall as +17, so on Kadane's maximum subarray — a page whose whole point is that a negative
   * run drags the running total down — the negative values were among the tallest bars on screen.
   *
   * Both ends include zero, so an all-positive array gives `low = 0` and a baseline at the foot
   * of the chart: exactly the layout this had before, to the pixel. Only an array that actually
   * contains a negative value lifts the baseline and hangs bars below it.
   */
  const high = Math.max(0, ...snapshot.elements.map((e) => e.value));
  const low = Math.min(0, ...snapshot.elements.map((e) => e.value));
  const span = Math.max(1, high - low);
  const baseline = barsTop + (high / span) * barsHeight;
  const hasNegative = low < 0;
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
      {Object.entries(snapshot.ranges).map(([name, [from, to]]) => {
        const bracket = (to - from + 1) * slot - gap;
        return (
          <div
            key={name}
            className="absolute border-t-2 border-l-2 border-r-2 text-[11px] leading-none"
            style={{
              left: from * slot + gap / 2,
              width: bracket,
              top: 4,
              height: RANGE_ROW - 8,
              borderColor: stateColor('active'),
            }}
            title={name}
          >
            {labelFits(name, bracket) && (
              <span
                className="text-ink bg-surface absolute -top-0.5 left-1 px-1 whitespace-nowrap"
                data-testid="range-label"
              >
                {name}
              </span>
            )}
          </div>
        );
      })}

      {/*
        A floor and four faint rules, drawn behind the bars. Without them the bars float on white
        and two of similar height cannot be told apart by eye — the whole chart was a default plot
        with nothing to measure against.
      */}
      <div
        className="absolute left-0 right-0"
        style={{
          top: barsTop,
          height: barsHeight,
          backgroundImage: 'linear-gradient(to top, var(--color-border) 1px, transparent 1px)',
          backgroundSize: `100% ${100 / GRID_BANDS}%`,
        }}
        data-testid="chart-grid"
        aria-hidden="true"
      />
      <div
        className="absolute left-0 right-0"
        style={{ top: floor, height: 1, background: 'var(--color-border-strong)' }}
        data-testid="chart-floor"
        aria-hidden="true"
      />

      {hasNegative && (
        <div
          className="absolute left-0 right-0"
          style={{ top: baseline, height: 1, background: 'var(--color-border-strong)' }}
          data-testid="zero-line"
          aria-hidden="true"
        />
      )}

      {/*
        A mark under whatever this step touched. The bar colours say the same thing, but they say
        it in the same place the persistent colours live: four steps into a run of compares, which
        blue pair is *this* step's is guesswork. The mark is only ever on the current step.
      */}
      {[...transient.entries()].map(([index, token]) => (
        <div
          key={`mark-${String(index)}`}
          className="absolute text-center text-[9px] leading-none"
          style={{
            left: index * slot,
            width: slot,
            top: floor + 2,
            color: stateColor(token),
          }}
          data-testid="compare-mark"
          aria-hidden="true"
        >
          ▲
        </div>
      ))}

      {snapshot.elements.map((el, i) => {
        const token: StateToken = transient.get(i) ?? persistent.get(i) ?? 'default';
        const h = Math.max(3, (Math.abs(el.value) / span) * barsHeight);
        // Positive bars rise from the baseline, negative ones hang beneath it.
        const top = el.value < 0 ? baseline : baseline - h;
        const style: CSSProperties = {
          position: 'absolute',
          left: i * slot + gap / 2,
          width: barWidth,
          top,
          height: h,
          background: stateColor(token),
          /*
           * A hairline of ink inside every bar.
           *
           * The resting fill is a mid-slate, and a page of them on a near-white plate was a
           * wash: the bars read as a region rather than as sixteen separate values, and the
           * boundary between two neighbours of similar height disappeared. An inset stroke at
           * 55% ink draws that boundary without touching a single fill, which matters because
           * the fills are the part the colour-blindness ledger in `tests/theme/contrast.test.ts`
           * pins by exact equality. It costs nothing and it is the whole difference between a
           * chart and a drawing.
           */
          boxShadow: 'inset 0 0 0 1.5px color-mix(in srgb, var(--color-ink) 55%, transparent)',
          // Rounded at the free end only, so a bar reads as standing on the floor rather than
          // floating above it. A bar hanging below zero is rounded at the bottom for the same
          // reason.
          borderRadius: el.value < 0 ? '0 0 4px 4px' : '4px 4px 0 0',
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
            {/*
              Settled bars carry a cap as well as a colour.
              Amber and lime are two of the clearest colours apart for normal vision — ΔE 46 —
              and two of the closest for a red-green dichromat, who sees both as olive at ΔE 6.
              On a sorting page those are the two states the legend promises you can tell apart,
              so colour alone cannot be what tells them apart. No recolouring fixes this: ten
              states do not fit in the roughly two dimensions dichromacy leaves, and every pair
              of them shares a legend somewhere in the catalogue.
              The cap sits inside the bar at its free end, so it never collides with the marks
              under the floor, holds at the six-pixel width a 60-value input gives, and survives
              being printed in grey.
            */}
            {token === 'sorted' && (
              <span
                className="absolute right-0 left-0"
                style={{
                  [el.value < 0 ? 'bottom' : 'top']: 0,
                  height: Math.min(4, Math.max(2, h / 8)),
                  background: stateInk('sorted'),
                  opacity: 0.5,
                  borderRadius: el.value < 0 ? '0 0 4px 4px' : '4px 4px 0 0',
                }}
                data-testid="settled-cap"
                aria-hidden="true"
              />
            )}
            {/* And a visited bar is hatched — the mark a rectangle takes, the way a node takes
                the ring. `renderers/marks` says why the mark follows the shape. */}
            {token === 'visited' && (
              <VisitedHatch radius={el.value < 0 ? '0 0 4px 4px' : '4px 4px 0 0'} />
            )}
            {showValues && (
              <span
                className="absolute left-0 right-0 text-center text-[11px] tabular-nums"
                // Every label sits in the one row under the chart rather than following its bar
                // up and down, which would scatter them once a baseline lifts off the floor. It
                // stays inside the bar so that a swap carries the label along with it.
                style={{ top: floor + MARK_ROW + 2 - top, color: 'var(--color-ink)' }}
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
            top: floor + MARK_ROW + VALUE_ROW,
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
              className="border-border rounded-[3px] border px-1 tabular-nums"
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
