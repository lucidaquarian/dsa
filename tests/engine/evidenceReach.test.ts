import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';

/**
 * Which pages `pnpm evidence` can take a step screenshot of.
 *
 * `scripts/evidence.mjs` steps a page with the arrow keys until the band reports an event type it
 * recognises, and photographs that frame. The recognised set is a hand-written list, and a page
 * whose events fall outside it is not a failure anyone sees: the capture simply throws, hours
 * later, when someone is assembling evidence for a PR.
 *
 * Measured when this was written: **84 of the 299 pages** could not be captured at all, and not
 * one of them was close to the 400-step budget — the budget was never the constraint, the list
 * was. Four second-choice types brought that to 39. Nothing watched the number, which is how it
 * got to 84.
 *
 * So it is watched here rather than in a browser: `stepToKeyEvent` presses a key and reads
 * `[data-event-type]`, which `StepBand` renders only for an event carrying a line, and that is
 * arithmetic over the trace. Validated against four pages actually driven in Chromium — two that
 * failed and two that worked — all four agreeing with this rule.
 */

/** The types `evidence.mjs` prefers, copied from it. */
const KEY_TYPES = new Set([
  'insert',
  'remove',
  'probe',
  'swap',
  'set',
  'found',
  'highlight',
  'link',
  'deleteNode',
  'highlightNode',
  'setCell',
  'pathCell',
  'rotate',
]);

/** What it settles for when a page offers none of the above. */
const FALLBACK_TYPES = new Set(['pointer', 'highlightCell', 'highlightEdge', 'compare']);

/**
 * The pages no capture can reach, each because its steps are panel updates and narration rather
 * than anything happening to a structure — `bucket-sort` sorts by moving values between panels,
 * `skip-list` reports levels, `kmp` narrates a table it has already built.
 *
 * Naming them rather than counting them, so this fails in both directions: a page that falls out
 * of reach joins the list only deliberately, and a page that becomes reachable has to be struck
 * off rather than quietly absorbed.
 */
const UNREACHABLE = [
  'aho-corasick',
  'binary-search-answer',
  'boyer-moore',
  'bucket-sort',
  'build-heap',
  'closest-pair',
  'fenwick-tree',
  'fibonacci-memoization',
  'fibonacci-recursive',
  'floyd-warshall',
  'graph-transpose',
  'heap-extract-min',
  'heap-insert',
  'heap-sort',
  'held-karp',
  'indexed-pq',
  'k-way-merge',
  'kd-range-query',
  'kd-tree',
  'kmp',
  'lfu-cache',
  'longest-repeated-substring',
  'lru-cache',
  'median-stream',
  'min-cost-path',
  'min-stack',
  'n-queens',
  'quad-tree',
  'queue-two-stacks',
  'radix-msd',
  'radix-sort',
  'range-tree',
  'skip-list',
  'stability-demo',
  'stack-two-queues',
  'strassen',
  'suffix-automaton',
  'top-k',
  'transitive-closure',
];

/** The step `evidence.mjs` would photograph, or null where it would throw. */
function capturable(events: { type: string; line?: number }[]): string | null {
  const shown = events.filter((e) => e.line !== undefined).slice(0, 400);
  const preferred = shown.find((e) => KEY_TYPES.has(e.type));
  if (preferred) return preferred.type;
  return shown.find((e) => FALLBACK_TYPES.has(e.type))?.type ?? null;
}

describe('what evidence can photograph', () => {
  it('reaches a frame on every page but the ones named', () => {
    const stuck: string[] = [];
    for (const meta of registry.all) {
      const trace = meta.run(meta.generateInput(1));
      if (capturable(trace.events) === null) stuck.push(meta.id);
    }
    expect(stuck.sort()).toEqual([...UNREACHABLE].sort());
  });

  it('runs out of recognised types rather than out of steps', () => {
    // The distinction the measurement turned on. If a page ever genuinely exhausts the budget,
    // raising it is the fix; while nothing does, raising it would fix nothing at all.
    const nearMisses: string[] = [];
    for (const meta of registry.all) {
      const trace = meta.run(meta.generateInput(1));
      if (capturable(trace.events) !== null) continue;
      const shown = trace.events.filter((e) => e.line !== undefined);
      const ever = shown.some((e) => KEY_TYPES.has(e.type) || FALLBACK_TYPES.has(e.type));
      if (ever) nearMisses.push(meta.id);
    }
    expect(nearMisses).toEqual([]);
  });

  it('prefers a first-choice moment over a second-choice one', () => {
    // Why the two tiers are not one set: merged, 78 pages would photograph an earlier and duller
    // frame. Bubble sort is the clearest — a pointer sliding at step 2 against the swap at 4.
    const bubble = registry.byId('bubble-sort');
    expect(bubble).toBeDefined();
    const events = bubble?.run(bubble.generateInput(1)).events ?? [];
    expect(capturable(events)).toBe('swap');
    const shown = events.filter((e) => e.line !== undefined);
    const firstFallback = shown.findIndex((e) => FALLBACK_TYPES.has(e.type));
    const firstPreferred = shown.findIndex((e) => KEY_TYPES.has(e.type));
    expect(firstFallback).toBeGreaterThanOrEqual(0);
    expect(firstFallback).toBeLessThan(firstPreferred);
  });
});
