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

/**
 * Event types that colour something without carrying a `style` of their own, and the states each
 * one puts on screen. Taken from what the renderers actually do, not from what the names suggest:
 * a `visit` shows up twice over, as the node in hand while the step is current and as a member of
 * the visited set for the rest of the run, so it implies both.
 *
 * Missing entries here are invisible: the page draws a state the key never mentions. That is what
 * happened to every traversal in the catalogue, whose visited nodes went unlisted because only
 * the four array events were known about.
 */
const IMPLIED: Readonly<Record<string, readonly StateToken[]>> = {
  compare: ['compare'],
  swap: ['swap'],
  set: ['active'],
  markSorted: ['sorted'],
  visit: ['active', 'visited'],
  rotate: ['swap'],
  addNode: ['active'],
  addEdge: ['active'],
  setNodeMeta: ['active'],
  setEdgeWeight: ['active'],
  createNode: ['active'],
  setNodeValue: ['active'],
  setChild: ['active'],
  link: ['active'],
  setCell: ['active'],
  pathCell: ['path'],
  // A dependency arrow colours its target and every source it reads from, which is what makes
  // every dynamic-programming table in the catalogue draw blue cells.
  dependency: ['active', 'compare'],
  // Hash pages: a probe run colours the slots it walked and the one it stopped on.
  probe: ['active', 'compare'],
  insert: ['active'],
  setValue: ['active'],
  remove: ['error'],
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
    for (const token of IMPLIED[event.type] ?? []) seen.add(token);
    // Panels wrap another structure's events one level down, so a composite page would
    // otherwise report no states at all.
    if (event.type === 'panels') {
      const inner: unknown = Reflect.get(event, 'events');
      if (Array.isArray(inner)) {
        for (const p of inner) {
          const nested: unknown = Reflect.get(p as object, 'event');
          if (nested === undefined) continue;
          const t: unknown = Reflect.get(nested as object, 'type');
          if (typeof t === 'string') for (const token of IMPLIED[t] ?? []) seen.add(token);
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
