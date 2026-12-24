/**
 * The whole run as a strip: one mark per bucket, coloured by what happened there.
 *
 * The product knows the shape of a run — where the swaps crowd, where values start settling,
 * how long the thing takes — and until now that shape was unavailable anywhere. A step counter
 * says 123 of 275 and tells you nothing about what the other 152 steps are going to be.
 *
 * The hard part is not the drawing, it is the downsampling. A 985-step trace across a 360px
 * phone is a third of a pixel per step, and ticks narrower than a pixel alias into banding that
 * *misreports* the shape — the one thing the strip exists to show. So the strip never draws more
 * marks than it has room for: it buckets the run and picks one state per bucket by priority,
 * which means a swap in a bucket of compares is never swallowed by the compares around it.
 */
import type { StateToken } from '@/theme/tokens';
import { statesOfEvent } from './legend';
import type { Trace, TracedKind } from './trace';

/**
 * How many marks the strip draws at most.
 *
 * Fixed rather than measured. The marks stretch to fill whatever width they are given, so 240
 * is 5.3px a mark on a 1280px canvas and 1.6px on a 390px phone — both above the sub-pixel
 * floor, with no `ResizeObserver` and no layout read on every frame. A run shorter than this
 * gets one mark per step, which is why a nine-step binary search reads as nine fat blocks
 * rather than as a fine grain: a short run should look short.
 */
export const RIBBON_BUCKETS = 240;

/**
 * Which state wins when a bucket holds several, most notable first.
 *
 * This ordering is what makes a downsampled strip honest. Compares outnumber everything in most
 * algorithms, so picking the commonest state per bucket would paint every sort the same blue
 * and hide exactly the events that distinguish one from another.
 */
const PRIORITY: readonly StateToken[] = [
  'error',
  'found',
  'sorted',
  'path',
  'swap',
  'active',
  'visited',
  'compare',
  'muted',
];

const RANK = new Map<StateToken, number>(PRIORITY.map((token, i) => [token, i]));

/** The one state a step is drawn as, or `null` where the step colours nothing. */
export function stateOfStep(event: unknown): StateToken | null {
  let best: StateToken | null = null;
  let bestRank = Number.POSITIVE_INFINITY;
  for (const token of statesOfEvent(event)) {
    const rank = RANK.get(token);
    if (rank !== undefined && rank < bestRank) {
      best = token;
      bestRank = rank;
    }
  }
  return best;
}

/**
 * One state per mark, back to front. `null` means the bucket coloured nothing.
 *
 * `buckets` is a ceiling, never a target: a trace with fewer steps than that returns one entry
 * per step, so the strip's grain is the run's own length.
 */
export function ribbonOf<K extends TracedKind>(
  trace: Trace<K> | null,
  buckets: number = RIBBON_BUCKETS,
): (StateToken | null)[] {
  const total = trace?.events.length ?? 0;
  if (trace === null || total === 0 || buckets <= 0) return [];
  const width = Math.min(Math.floor(buckets), total);
  const out: (StateToken | null)[] = Array.from({ length: width }, () => null);
  for (let i = 0; i < total; i++) {
    // Floor of a scaled index rather than a running counter: it spreads the remainder evenly
    // and can never land past the last bucket, however the two numbers divide.
    const slot = Math.floor((i * width) / total);
    const state = stateOfStep(trace.events[i]);
    if (state === null) continue;
    const held = out[slot];
    if (held === null || held === undefined) {
      out[slot] = state;
      continue;
    }
    if ((RANK.get(state) ?? Infinity) < (RANK.get(held) ?? Infinity)) out[slot] = state;
  }
  return out;
}
