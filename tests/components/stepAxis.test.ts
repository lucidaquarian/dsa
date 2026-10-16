import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { phaseTicks } from '@/components/StepAxis';

/**
 * What the scrubber can say about where you are.
 *
 * A page names a place in its algorithm with `t.phase(...)` — 'gap 7', 'runs of 2', 'size 3' — and
 * the axis labels the scrubber with those, so a position on it is a place in the algorithm rather
 * than a fraction of a trace.
 *
 * It used to read `t.note(...)`, the general per-step marker, on the rule that two to eight notes
 * with at least two distinct texts had to be a phase structure. That rule is unsound, and this is
 * the measurement that showed it. Swept over seeds 1 to 6, it labelled 39 pages — and **18 of them
 * had an axis on some inputs and none on others**, because a step marker that happens to fire two
 * or three times in a run is indistinguishable from a phase from the outside:
 *
 *   prime-factorisation, seed 2: 'skip 3 | skip 4 | skip 6 | skip 7 | skip 8 | skip 9'
 *   dfs-iterative, seed 3:      'skip | done'
 *   union-find, seed 1:         'union | swap | union'
 *
 * No count can tell those from phases, so the page says which it means. What the axis keeps is the
 * arithmetic it still needs: an opening phase at step 1 says nothing the left end does not, a
 * repeated label is the same phase carrying on, and more than eight do not fit under a slider.
 */

const traceFor = (id: string, seed = 1) => {
  const meta = registry.byId(id);
  if (!meta) throw new Error(`no page ${id}`);
  return meta.run(meta.generateInput(seed));
};

const ticksFor = (id: string, seed = 1) => phaseTicks(traceFor(id, seed));

/** Every marker the page emits, phase or not — the channel the ticks are drawn from, and its rest. */
const markers = (id: string, seed = 1) =>
  traceFor(id, seed)
    .events.flatMap((event, i) =>
      event.type === 'note'
        ? [
            {
              at: i + 1,
              label: (event as { text: string }).text,
              phase: (event as { phase?: true }).phase === true,
            },
          ]
        : [],
    )
    .filter((tick) => tick.at > 1);

describe('the phases under the scrubber', () => {
  it('labels a page that marks its own passes', () => {
    // Comb sort shrinks the gap each pass and says so, which is exactly what an axis is for.
    expect(ticksFor('comb-sort').map((t) => t.label)).toEqual([
      'gap 10',
      'gap 7',
      'gap 5',
      'gap 3',
      'gap 2',
      'gap 1',
    ]);
    expect(ticksFor('shell-sort').map((t) => t.label)).toEqual(['gap 7', 'gap 3', 'gap 1']);
    expect(ticksFor('list-merge-sort').map((t) => t.label)).toEqual([
      'runs of 1',
      'runs of 2',
      'runs of 4',
    ]);
    expect(ticksFor('held-karp').map((t) => t.label)).toEqual([
      'size 2',
      'size 3',
      'size 4',
      'size 5',
    ]);
    expect(ticksFor('amortized-doubling').map((t) => t.label)).toEqual([
      'capacity 2',
      'capacity 4',
      'capacity 8',
      'capacity 16',
    ]);
  });

  it('says a repeated phase once', () => {
    // Comb sort's last two passes are both at gap 1 — it keeps going at 1 until a pass swaps
    // nothing — so the axis names the phase where it starts and not again after that.
    expect(markers('comb-sort').filter((t) => t.label === 'gap 1')).toHaveLength(2);
    expect(ticksFor('comb-sort').filter((t) => t.label === 'gap 1')).toHaveLength(1);
  });

  it('draws a phase and ignores a marker, on the same page', () => {
    // Comb sort emits 'start' as a plain note and its gaps as phases. The axis has to read the
    // flag rather than the count, because on this page both channels are in use at once.
    const all = markers('comb-sort', 1);
    expect(all.some((m) => !m.phase)).toBe(false); // 'start' is at step 1 and dropped above
    const withStart = traceFor('comb-sort', 1).events.filter((e) => e.type === 'note');
    expect(withStart.some((e) => (e as { phase?: true }).phase !== true)).toBe(true);
    expect(ticksFor('comb-sort').every((t) => t.label.startsWith('gap'))).toBe(true);
  });

  it('leaves a page plain when its markers are not phases', () => {
    // Each of these emits notes — some of them a great many — and not one is a phase. Before the
    // channel existed, the first two were labelled on some seeds and not others.
    for (const id of [
      'prime-factorisation',
      'dfs-iterative',
      'union-find',
      'a-star',
      'tower-of-hanoi',
      'bubble-sort',
      'binary-search',
    ]) {
      expect(ticksFor(id), id).toEqual([]);
      expect(
        markers(id).every((m) => !m.phase),
        `${id} emits no phase`,
      ).toBe(true);
    }
    // And the point of naming a-star: seventeen 'push' markers, which the old count-based rule
    // kept out by luck rather than by rule — two of them would have been labelled.
    expect(markers('a-star').length).toBeGreaterThan(8);
  });

  it('puts each tick at the step whose state the phase describes', () => {
    const trace = traceFor('shell-sort');
    for (const tick of phaseTicks(trace)) {
      // The cursor counts states, not events: at `tick.at` the phase's event has just been
      // applied, so the event one back is the phase itself.
      const event = trace.events[tick.at - 1];
      expect(event?.type).toBe('note');
      expect((event as { phase?: true } | undefined)?.phase).toBe(true);
      expect((event as { text?: string } | undefined)?.text).toBe(tick.label);
      expect(tick.at).toBeGreaterThan(1);
      expect(tick.at).toBeLessThanOrEqual(trace.events.length);
    }
  });

  it('shows the same pages an axis whatever the input draws', () => {
    // The flicker is what gave the old rule away, so it is pinned rather than left to be noticed:
    // a page with phases has them on every seed, because its structure comes from the algorithm
    // and not from the values. One page is allowed to vary and has to say why.
    // A page whose phase COUNT comes from the input, not from the algorithm, legitimately has an
    // axis on some draws and not others — one phase is not an axis. Each one is named with the
    // reason, measured, so the flicker that gave the old note-reading rule away cannot come back
    // unnoticed: an unexplained page fails here.
    const VARIES: Record<string, string> = {
      'splay-tree': 'an access needing one rotation has one phase',
      'connected-components': 'the phase count is the component count; 1 on a connected draw',
      'bellman-ford': 'rounds run until nothing changes, which is one round on most draws',
      'hopcroft-karp': 'phases run until no augmenting path; a matching found in one has one',
      johnson: 'a negative cycle ends the run after "potentials", so the other two never happen',
    };
    const flickering: string[] = [];
    for (const meta of registry.all) {
      const seeds = [1, 2, 3, 4, 5, 6].filter(
        (seed) => phaseTicks(meta.run(meta.generateInput(seed))).length > 0,
      );
      if (seeds.length > 0 && seeds.length < 6 && !(meta.id in VARIES)) {
        flickering.push(`${meta.id}: ticks on seeds ${seeds.join(', ')} only`);
      }
    }
    expect(flickering.sort()).toEqual([]);
  });

  it('draws something on every page that names a phase at all', () => {
    // The other direction of the same rule. A page that emits phases and never gets an axis out
    // of them is spending events on nothing, and the named list below cannot see it: that list
    // says which pages are labelled, not which ones tried. Three pages were in this state when
    // the check was written and none of them was failing anything —
    //
    //   kosaraju-scc:   'finish order' a phase, 'reverse' still a plain marker, one phase, no axis
    //   tree-serialise: 'rebuild' a phase, 'written' still a plain marker, likewise
    //   interval-tree:  its opening sentence named a phase, on step 1, where the axis drops it
    //
    // — because each page's own comment described two phases while the code emitted one. A page
    // that legitimately reaches one phase on these seeds says so here, with the reason.
    const NEVER: Record<string, string> = {
      'konig-cover':
        'the walk is only labelled where the matching leaves a free left node, and at the ' +
        "schema's smallest bipartite graphs the left side is matched on every seed",
    };
    const silent: string[] = [];
    for (const meta of registry.all) {
      const seeds = [1, 2, 3, 4, 5, 6];
      const emits = seeds.some((seed) =>
        meta
          .run(meta.generateInput(seed))
          .events.some(
            (event) => event.type === 'note' && (event as { phase?: true }).phase === true,
          ),
      );
      const draws = seeds.some((seed) => phaseTicks(meta.run(meta.generateInput(seed))).length > 0);
      if (emits && !draws && !(meta.id in NEVER)) silent.push(`${meta.id}: phases, but no axis`);
    }
    expect(silent.sort()).toEqual([]);
  });

  it('never offers more ticks than an axis can label, on any page', () => {
    const labelled: string[] = [];
    for (const meta of registry.all) {
      const trace = meta.run(meta.generateInput(1));
      const ticks = phaseTicks(trace);
      expect(ticks.length, meta.id).toBeLessThanOrEqual(8);
      for (const tick of ticks) {
        expect(tick.at, `${meta.id} tick inside the trace`).toBeLessThanOrEqual(
          trace.events.length,
        );
        expect(tick.label.length, `${meta.id} tick has a label`).toBeGreaterThan(0);
        // Twelve characters is what fits under a slider on a phone; the axis hides a crowded
        // label below `lg`, but it cannot shorten a long one.
        expect(
          tick.label.length,
          `${meta.id}: "${tick.label}" is too long for the axis`,
        ).toBeLessThanOrEqual(12);
      }
      if (ticks.length > 0) labelled.push(meta.id);
    }
    // Measured on seed 1, which is why the three pages in VARIES that have no axis there —
    // bellman-ford, connected-components and johnson — are in that map and not in this list.
    // Named rather than counted, so each group of the content pass has to extend this list
    // deliberately and a page that loses its phases shows up as a removal rather than a number
    // that quietly slipped. The eight migrated with the channel, then the graph families,
    // then the trees and the dynamic programming, kosaraju-scc once its second pass became a
    // phase rather than a plain marker, and then the arrays, the sorts, the strings and the
    // lists.
    expect(labelled.sort()).toEqual([
      'amortized-doubling',
      'anagram-check',
      'array-rotation',
      'bfs',
      'boruvka',
      'bucket-sort',
      'cache-oblivious-layout',
      'centroid-decomposition',
      'coin-change-ways',
      'comb-sort',
      'count-inversions',
      'counting-sort',
      'difference-array',
      'dinic',
      'dynamic-array',
      'edit-distance',
      'edmonds-karp',
      'egg-drop',
      'expression-tree',
      'fenwick-tree',
      'floyd-warshall',
      'ford-fulkerson',
      'graph-transpose',
      'heavy-light-decomposition',
      'held-karp',
      'hopcroft-karp',
      'huffman-tree',
      'hungarian',
      'interval-tree',
      'kd-tree',
      'kmp',
      'knapsack-01',
      'knapsack-01-1d',
      'knuth-optimization',
      'kosaraju-scc',
      'lca-binary-lifting',
      'linked-list-doubly',
      'list-merge-sort',
      'list-palindrome',
      'longest-common-subsequence',
      'longest-palindromic-subsequence',
      'longest-repeated-substring',
      'majority-vote',
      'matrix-chain-multiplication',
      'matrix-rotate',
      'matrix-spiral',
      'merge-sort',
      'merge-sort-tree',
      'min-cost-path',
      'min-cut',
      'minimax-alpha-beta',
      'mos-algorithm',
      'mst-verification',
      'order-statistics-tree',
      'palindrome-partitioning',
      'persistent-segment-tree',
      'planarity-check',
      'prefix-sums',
      'prufer-code',
      'quad-tree',
      'radix-sort',
      'radix-tree',
      'rerooting-dp',
      'rod-cutting',
      'rope',
      'second-best-mst',
      'segment-tree',
      'segment-tree-lazy',
      'shell-sort',
      'shortest-common-supersequence',
      'skip-list',
      'sparse-table',
      'splay-tree',
      'sqrt-decomposition',
      'stability-demo',
      'static-array',
      'suffix-array',
      'suffix-automaton',
      'target-sum',
      'threaded-binary-tree',
      'tim-sort',
      'top-k',
      'transitive-closure',
      'tree-diameter',
      'tree-max-independent-set',
      'tree-serialise',
      'triangle-path',
      'trie',
      'two-sat',
    ]);
  });
});
