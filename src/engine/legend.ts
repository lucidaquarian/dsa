/**
 * What the colours on the canvas mean, worked out from the trace itself.
 *
 * The alternative — a fixed legend per structure kind — is wrong on most of the catalogue: a
 * binary search and a bubble sort are both arrays, and only one of them ever settles anything.
 * Reading the trace means the legend lists the states this algorithm actually reaches, and no
 * page carries a swatch for something it never does.
 */
import type { StateToken } from '@/theme/tokens';
import type { HighlightStyle, Trace, TracedKind } from './trace';

export interface LegendEntry {
  token: StateToken;
  label: string;
}

/** The order swatches read in: what happens first, then what it leaves behind. */
const ORDER: readonly StateToken[] = [
  'compare',
  'active',
  'swap',
  'visited',
  'path',
  'found',
  'sorted',
  'muted',
  'error',
];

const LABELS: Readonly<Record<StateToken, string>> = {
  default: 'Untouched',
  active: 'Being written',
  compare: 'Comparing',
  swap: 'Swapped',
  sorted: 'Settled',
  visited: 'Visited',
  path: 'On the path',
  found: 'Found',
  error: 'Rejected',
  muted: 'Ruled out',
  pointer: 'Pointer',
};

/** Event types that colour something without carrying a `style` of their own. */
const IMPLIED: Readonly<Record<string, StateToken>> = {
  compare: 'compare',
  swap: 'swap',
  set: 'active',
  markSorted: 'sorted',
};

function isStyled(event: unknown): event is { style: HighlightStyle } {
  return (
    typeof event === 'object' && event !== null && typeof Reflect.get(event, 'style') === 'string'
  );
}

/**
 * The states `trace` reaches, in reading order. Includes the untouched swatch whenever anything
 * else is coloured, because "not yet" is the state most of the picture is in and it is the one
 * that goes unexplained.
 */
export function legendFor<K extends TracedKind>(trace: Trace<K>): LegendEntry[] {
  const seen = new Set<StateToken>();
  for (const event of trace.events) {
    const implied = IMPLIED[event.type];
    if (implied !== undefined) seen.add(implied);
    // Panels wrap another structure's events one level down, so a composite page would
    // otherwise report no states at all.
    if (event.type === 'panels') {
      const inner: unknown = Reflect.get(event, 'events');
      if (Array.isArray(inner)) {
        for (const p of inner) {
          const nested: unknown = Reflect.get(p as object, 'event');
          if (nested === undefined) continue;
          const t: unknown = Reflect.get(nested as object, 'type');
          if (typeof t === 'string' && IMPLIED[t] !== undefined) seen.add(IMPLIED[t]);
          if (isStyled(nested)) seen.add(nested.style);
        }
      }
    }
    if (isStyled(event)) seen.add(event.style);
  }
  if (seen.size === 0) return [];
  const entries = ORDER.filter((t) => seen.has(t)).map((token) => ({
    token,
    label: LABELS[token],
  }));
  // "Unsorted" only where there is a sort to be unsorted for; everywhere else the grey bars are
  // simply the ones nothing has happened to yet.
  entries.push({ token: 'default', label: seen.has('sorted') ? 'Unsorted' : LABELS.default });
  return entries;
}
