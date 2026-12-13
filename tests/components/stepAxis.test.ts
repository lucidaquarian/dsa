import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import type { Tick } from '@/components/StepAxis';
import {
  FLIP_AFTER,
  phaseTicks,
  placeTicks,
  TRACK_NARROW,
  TRACK_WIDE,
} from '@/components/StepAxis';
import { ArrayTracer } from '@/engine/tracer';
import { validateInput } from '@/engine/validate';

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
      'partition-equal-subset':
        'an odd total is answered before any table is built, and seed 3 sums to 35',
      'exponential-search':
        'a target inside the first bound needs no doubling; seed 6 looks for the second value',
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
    // phase rather than a plain marker, then the arrays, the sorts, the strings and the
    // lists, then the heaps, the enumerations, the sieves and the hashes, and last the
    // geometry, the searches, the greedy pages and the bit tricks.
    expect(labelled.sort()).toEqual([
      'amortized-doubling',
      'amortized-union-find',
      'anagram-check',
      'array-rotation',
      'bfs',
      'binary-search-answer',
      'binomial-heap',
      'bit-mask-ops',
      'bloom-filter',
      'boruvka',
      'bucket-sort',
      'build-heap',
      'cache-oblivious-layout',
      'centroid-decomposition',
      'closest-pair',
      'coin-change-greedy',
      'coin-change-ways',
      'comb-sort',
      'combinations-enumeration',
      'consistent-hashing',
      'count-inversions',
      'count-set-bits',
      'counting-sort',
      'cuckoo-hashing',
      'd-ary-heap',
      'difference-array',
      'dinic',
      'dynamic-array',
      'edit-distance',
      'edmonds-karp',
      'egg-drop',
      'exponential-search',
      'expression-tree',
      'fast-fourier-transform',
      'fenwick-tree',
      'fibonacci-heap',
      'floyd-warshall',
      'ford-fulkerson',
      'gas-station',
      'gcd-euclid',
      'graph-transpose',
      'growth-rates',
      'heavy-light-decomposition',
      'held-karp',
      'hopcroft-karp',
      'huffman-tree',
      'hungarian',
      'indexed-pq',
      'interval-tree',
      'jump-search',
      'k-way-merge',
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
      'master-theorem',
      'matrix-chain-multiplication',
      'matrix-exponentiation',
      'matrix-rotate',
      'matrix-spiral',
      'merge-sort',
      'merge-sort-tree',
      'min-cost-path',
      'min-cut',
      'minimax-alpha-beta',
      'monotone-chain',
      'mos-algorithm',
      'mst-verification',
      'order-statistics-tree',
      'pairing-heap',
      'palindrome-partitioning',
      'partition-equal-subset',
      'permutations-enumeration',
      'persistent-segment-tree',
      'planarity-check',
      'prefix-sums',
      'prufer-code',
      'quad-tree',
      'radix-sort',
      'radix-tree',
      'range-tree',
      'rerooting-dp',
      'rod-cutting',
      'rope',
      'second-best-mst',
      'segment-tree',
      'segment-tree-lazy',
      'shell-sort',
      'shortest-common-supersequence',
      'sieve-eratosthenes',
      'skip-list',
      'sparse-table',
      'splay-tree',
      'sqrt-decomposition',
      'stability-demo',
      'static-array',
      'strassen',
      'subsets-enumeration',
      'suffix-array',
      'suffix-automaton',
      'target-sum',
      'ternary-search',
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

/**
 * What the axis does with a run that names more phases than it can label.
 *
 * It used to do the worst of the three available things: the labels do not fit, so either some of
 * them go or all of them do, and all of them going looks exactly like a page that never named a
 * phase. Comb sort at the top of its own schema reaches eleven gaps and went silent, and
 * `knuth-optimization` had a hand-computed `n - 1 <= 8` in it so it could choose to go plain
 * rather than be blanked — a page should not have to know the axis's limit.
 */
describe('a run with more phases than fit under the slider', () => {
  /** A trace that is nothing but markers, for the arithmetic the axis does on them. */
  const phasesOnly = (labels: string[]) => {
    const t = ArrayTracer.fromValues([3, 1, 2]);
    // An opening marker, so the phases that follow are past step 1 and none is dropped for
    // sitting where the axis's left end already is.
    t.line(1).say('start').note('start');
    for (const label of labels) t.line(1).say(label).phase(label);
    return t.finish();
  };
  const numbered = (count: number) => Array.from({ length: count }, (_, i) => `step ${String(i)}`);
  const at = (label: string) => Number(label.slice('step '.length));

  it('thins to eight, keeping the first phase and the last', () => {
    const ticks = phaseTicks(phasesOnly(numbered(20)));
    expect(ticks).toHaveLength(8);
    expect(ticks[0]?.label).toBe('step 0');
    expect(ticks.at(-1)?.label).toBe('step 19');
  });

  it('chooses among the phases rather than inventing any', () => {
    // Every tick is one the page named, at the step the page named it, in the page's own order.
    const trace = phasesOnly(numbered(20));
    const named = trace.events.flatMap((event, i) =>
      event.type === 'note' && (event as { phase?: true }).phase === true
        ? [{ at: i + 1, label: (event as { text: string }).text }]
        : [],
    );
    const ticks = phaseTicks(trace);
    expect(ticks).toHaveLength(8);
    for (const tick of ticks) expect(named, tick.label).toContainEqual(tick);
    expect(ticks.map((t) => t.at)).toEqual([...ticks.map((t) => t.at)].sort((a, b) => a - b));
  });

  it('spreads them through the run rather than taking the first eight', () => {
    // Thinned by index: 20 phases down to 8 is every third of them, give or take one, so the
    // eight that survive cover the whole run instead of crowding into its opening.
    const kept = phaseTicks(phasesOnly(numbered(20))).map((tick) => at(tick.label));
    expect(kept).toHaveLength(8);
    const gaps = kept.slice(1).map((n, i) => n - (kept[i] ?? 0));
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
    expect(Math.min(...gaps)).toBeGreaterThan(1);
  });

  it('leaves a run of exactly eight phases alone', () => {
    expect(phaseTicks(phasesOnly(numbered(8))).map((t) => t.label)).toEqual(numbered(8));
  });

  it('thins a ninth phase rather than dropping all nine', () => {
    // The regression this is here for. One phase more than the axis could label used to take
    // every label off the page.
    const ticks = phaseTicks(phasesOnly(numbered(9)));
    expect(ticks).toHaveLength(8);
    expect(ticks.map((t) => t.label)).toContain('step 0');
    expect(ticks.map((t) => t.label)).toContain('step 8');
  });

  it('still says a repeated phase once, on both sides of the thinning', () => {
    // Collapsed before, so a repeated label does not take one of the eight places; and after,
    // because thinning can drop what stood between two passes that share a label.
    const labels = [...numbered(11), 'step 10', 'step 10'];
    const ticks = phaseTicks(phasesOnly(labels));
    expect(ticks.filter((t) => t.label === 'step 10')).toHaveLength(1);
    expect(new Set(ticks.map((t) => t.label)).size).toBe(ticks.length);
  });

  it('keeps comb sort labelled at the top of its own schema', () => {
    // The measured case, and a reader-reachable one: the array field goes well past the dozen
    // values the generator hands out, and every extra value is another gap to shrink through.
    const meta = registry.byId('comb-sort');
    if (!meta) throw new Error('no comb-sort');
    const field = meta.inputSchema.fields.find((f) => f.kind === 'intArray');
    if (field?.kind !== 'intArray') throw new Error('comb-sort takes an array');
    const [lo, hi] = field.range;
    const full = {
      values: Array.from({ length: field.size.max }, (_, i) => lo + ((i * 7) % (hi - lo + 1))),
    };
    // Legal input, not a contrived one: this is what the Edit panel and a shared link both allow.
    expect(validateInput(meta.inputSchema, full)).toBeNull();
    const trace = meta.run(full);
    const named = trace.events.filter(
      (event) => event.type === 'note' && (event as { phase?: true }).phase === true,
    );
    expect(named.length, 'the case the ceiling used to blank').toBeGreaterThan(8);
    const ticks = phaseTicks(trace);
    expect(ticks).toHaveLength(8);
    expect(ticks[0]?.label).toBe((named[0] as { text: string }).text);
    expect(ticks.at(-1)?.label).toBe('gap 1');
  });
});

/**
 * Whether the labels the axis keeps actually fit side by side.
 *
 * `phaseTicks` decides which phases are worth naming; `placeTicks` decides which of those names
 * can be drawn without being written over each other. Everything above tests the first. This
 * tests the second, and it tests it over the whole catalogue, because sampling is exactly how
 * the faults it now guards got in: `scripts/layout-check.mjs` loads one algorithm page per
 * renderer, and for the axis that is a single page — so a rule calibrated on comb sort's short
 * labels passed the gate while 21 of the 299 pages wrote one label on top of another at 390px,
 * and 7 still did at 1280px.
 *
 * The widths below are measurements, not the model. `placeTicks` approximates a label as
 * `12 + 5.5 * length` pixels; these are the widest labels Chromium actually drew at each length,
 * taken over all 376 the catalogue shows at 390px. Checking the one against the other is the
 * point — a test that re-stated the model could only ever agree with it.
 */
describe('the room a label needs', () => {
  /** The widest label Chromium draws at each length, measured at `text-[10px]` with its rule. */
  const MEASURED: Record<number, number> = {
    3: 25,
    4: 29,
    5: 35,
    6: 41,
    7: 49,
    8: 52,
    9: 57,
    10: 64,
    11: 66,
    12: 70,
  };
  // Under three characters nothing was measured, and 'DFS' at 25px is the widest short label
  // there is; over twelve the catalogue does not go, and another test holds it there.
  const widthPx = (label: string) =>
    MEASURED[label.length] ?? (label.length < 3 ? 25 : LABEL_FALLBACK(label.length));
  const LABEL_FALLBACK = (n: number) => 12 + 5.5 * n;

  /** Where a kept label sits on a track of `track` pixels, in pixels, flip included. */
  const boxesOn = (ticks: Tick[], total: number, track: number, wide: boolean) =>
    placeTicks(ticks, total)
      .filter((tick) => (wide ? !tick.crowdedWide : !tick.crowded))
      .map((tick) => {
        const w = widthPx(tick.label);
        const at = tick.pc * track;
        const start = tick.pc > FLIP_AFTER ? at - w : at;
        return { label: tick.label, start, end: start + w };
      })
      .sort((a, b) => a.start - b.start);

  /*
   * The tracks, measured in Chromium, NOT read from the component.
   *
   * Importing its constants here would make the check circular: the rule would reserve room on
   * whatever track it believes in and then be marked against that same belief. Reading the wide
   * track off a 1280px window gives 737px and passes such a check, and is wrong — `lg` brings the
   * 352px code pane in, so the track is *narrowest* at the first width that shows it. Measured:
   * 390px window -> 274px track, 768 -> 652, **1024 -> 481**, 1280 -> 737, 1920 -> 1377.
   */
  const REGIMES = [
    { name: 'a phone', track: 274, wide: false },
    { name: 'the first width that shows the code pane', track: 481, wide: true },
  ];

  it('reserves room on the narrowest track of each regime', () => {
    // Stated separately so a drift in either constant says which one and why, rather than
    // surfacing as an overlap somewhere in the catalogue.
    expect(TRACK_NARROW, 'the phone track measured 274px').toBe(274);
    expect(
      TRACK_WIDE,
      'the track at 1024px — where the code pane first appears — measured 481px',
    ).toBe(481);
  });

  it('never keeps two labels that would be written over each other, on any page', () => {
    const collisions: string[] = [];
    for (const meta of registry.all) {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const trace = meta.run(meta.generateInput(seed));
        const ticks = phaseTicks(trace);
        if (ticks.length === 0) continue;
        for (const regime of REGIMES) {
          const boxes = boxesOn(ticks, trace.events.length, regime.track, regime.wide);
          for (let i = 1; i < boxes.length; i++) {
            const left = boxes[i - 1];
            const right = boxes[i];
            if (!left || !right) continue;
            if (right.start < left.end - 1) {
              collisions.push(
                `${meta.id} seed ${String(seed)} on ${regime.name}: "${left.label}" ends at ` +
                  `${String(Math.round(left.end))}px, "${right.label}" starts at ` +
                  `${String(Math.round(right.start))}px`,
              );
            }
          }
        }
      }
    }
    expect([...new Set(collisions)].sort()).toEqual([]);
  });

  it('keeps two labels or none, so one never names a boundary it does not divide', () => {
    const lonely: string[] = [];
    for (const meta of registry.all) {
      const trace = meta.run(meta.generateInput(1));
      const ticks = phaseTicks(trace);
      if (ticks.length === 0) continue;
      const placed = placeTicks(ticks, trace.events.length);
      for (const regime of REGIMES) {
        const shown = placed.filter((tick) => (regime.wide ? !tick.crowdedWide : !tick.crowded));
        if (shown.length === 1) lonely.push(`${meta.id} on ${regime.name}`);
      }
    }
    expect(lonely.sort()).toEqual([]);
  });

  it('gives a wide track back the labels only a phone cannot fit', () => {
    /*
     * The other direction, and it needs saying separately: reserving too much room never shows
     * up as an overlap, so the check above passes just as happily when both regimes are the same
     * set. That is not a neutral outcome — it is the `hidden lg:inline` behaviour thrown away,
     * with every label a phone cannot fit withheld from a desktop that has room for it.
     *
     * So: the sets nest, because the wide track reserves strictly less room than the narrow one;
     * and they are genuinely two sets, because a catalogue where they coincide means the wide
     * pass is doing nothing.
     */
    let narrowShown = 0;
    let wideShown = 0;
    let pagesWhereWideShowsMore = 0;
    for (const meta of registry.all) {
      const trace = meta.run(meta.generateInput(1));
      const ticks = phaseTicks(trace);
      if (ticks.length === 0) continue;
      const placed = placeTicks(ticks, trace.events.length);
      for (const tick of placed) {
        expect(
          tick.crowdedWide && !tick.crowded,
          `${meta.id} hides "${tick.label}" on a wide track but keeps it on a phone`,
        ).toBe(false);
      }
      const n = placed.filter((tick) => !tick.crowded).length;
      const w = placed.filter((tick) => !tick.crowdedWide).length;
      narrowShown += n;
      wideShown += w;
      if (w > n) pagesWhereWideShowsMore++;
    }
    expect(wideShown).toBeGreaterThan(narrowShown);
    // Measured: 295 labels fit a phone and 345 fit the first width that shows the code pane,
    // over 42 pages. A figure near zero here means the wide pass has stopped mattering.
    expect(pagesWhereWideShowsMore).toBeGreaterThan(20);
  });

  it('charges a flipped label to the left of its tick, where it is actually drawn', () => {
    // The fault this rule was missing, as arithmetic. Two ticks 16% apart, the second past
    // `FLIP_AFTER`: it hangs leftward, so the pair needs room for both labels, not for one.
    const ticks: Tick[] = [
      { at: 74, label: 'cross 5' },
      { at: 89, label: 'cross 7' },
    ];
    const placed = placeTicks(ticks, 100);
    expect(placed[1]?.pc).toBeGreaterThan(FLIP_AFTER);
    // Both drawn would overlap, so the axis draws neither rather than one of them.
    expect(placed.filter((tick) => !tick.crowded)).toHaveLength(0);
  });
});
