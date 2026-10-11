import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { segmentIntersection } from '@/algorithms/geometry/segmentIntersection';
import {
  allCrossings,
  generalPosition,
  generateSegments,
  segmentCount,
  wellSpaced,
} from '@/algorithms/geometry/segmentInput';
import { activitySelection } from '@/algorithms/intervals/activitySelection';
import {
  bestPossible,
  generateActivities,
  greedyPick,
  intervals,
  type Interval,
} from '@/algorithms/intervals/input';
import {
  discCount,
  generateHanoi,
  hanoiSchema,
  optimalMoves,
} from '@/algorithms/recursion/hanoiInput';
import { towerOfHanoi } from '@/algorithms/recursion/towerOfHanoi';
import { describeSnapshot } from '@/engine/describe';
import type { AlgorithmMeta, IntField } from '@/engine/registry';
import type { GridSnapshot, TracedKind, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [1, 2, 3, 4, 5, 6];

const lastOf = <K extends TracedKind>(trace: Trace<K>): Trace<K>['initial'] =>
  trace.snapshots.at(-1) ?? trace.initial;

const numbers = (value: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (typeof value !== 'object' || value === null) return out;
  for (const [k, v] of Object.entries(value)) if (typeof v === 'number') out[k] = v;
  return out;
};

// ---------------------------------------------------------------------------
// Catalogue-wide invariants, replicated because the engine suite only sees a
// page once it is registered, and these pages arrive with this file.
// ---------------------------------------------------------------------------

const PLURALS = ['activities', 'calls', 'crossings', 'discs', 'moves', 'pairs', 'segments'];
const singularPlural = new RegExp(`\\b1 (${PLURALS.join('|')})\\b`);

function expectPageInvariants(meta: AlgorithmMeta, seeds: number[]): void {
  for (const seed of seeds) {
    const input = meta.generateInput(seed);
    const trace = meta.run(input);
    expectValidLineReferences(meta, trace);
    expect(meta.run(input), `${meta.id} seed ${seed} is deterministic`).toEqual(trace);

    for (const event of trace.events) {
      const message = event.message;
      if (message === undefined) continue;
      expect(singularPlural.test(message), `${meta.id} seed ${seed}: ${message}`).toBe(false);
      expect(message, `${meta.id} seed ${seed}`).not.toMatch(/undefined|NaN|Infinity/);
    }

    for (const snapshot of [trace.initial, lastOf(trace)]) {
      const text = describeSnapshot(trace.structure, snapshot);
      expect(text.length, meta.id).toBeGreaterThan(0);
      expect(text.endsWith('.'), `${meta.id}: ${text}`).toBe(true);
      expect(text, meta.id).not.toMatch(/undefined|NaN/);
    }
    expect(
      describeSnapshot(trace.structure, lastOf(trace)),
      `${meta.id} seed ${seed} says the same thing at both ends`,
    ).not.toBe(describeSnapshot(trace.structure, trace.initial));
  }
}

describe.each([
  ['Tower of Hanoi', towerOfHanoi as AlgorithmMeta],
  ['Activity selection', activitySelection as AlgorithmMeta],
  ['Segment intersection', segmentIntersection as AlgorithmMeta],
])('%s', (_name, meta) => {
  it('references real lines, stays deterministic, and keeps the catalogue invariants', () => {
    expectPageInvariants(meta, SEEDS);
  });
});

// ---------------------------------------------------------------------------
// Tower of Hanoi
// ---------------------------------------------------------------------------

/** A peg read off the drawing, top disc first. */
const pegOf = (snapshot: GridSnapshot, col: number): number[] =>
  snapshot.cells.map((row) => row[col]).filter((v): v is number => typeof v === 'number');

/** The disc counts the panel will accept, so the pins below cover the whole of it. */
const discRange = (): [number, number] | undefined =>
  hanoiSchema.fields.find((f): f is IntField => f.kind === 'int' && f.key === 'discs')?.range;

/**
 * The calls a correct solver makes, from the definition in `content/tower-of-hanoi.md`: every
 * entry is counted, and the calls that find nothing to move are counted apart. The page's own
 * claims about those two quantities are what is under test, so neither is quoted from it.
 */
const callCounts = (n: number): { total: number; base: number } => {
  let total = 0;
  let base = 0;
  const go = (k: number): void => {
    total++;
    if (k === 0) {
      base++;
      return;
    }
    go(k - 1);
    go(k - 1);
  };
  go(n);
  return { total, base };
};

// Vitest runs from the repository root. The claim pinned below is a code comment rather than a
// step message, so it is read off the file; everything it is checked against is computed here.
const hanoiSource = readFileSync(
  path.resolve(process.cwd(), 'src/algorithms/recursion/towerOfHanoi.ts'),
  'utf8',
);

describe('Tower of Hanoi', () => {
  it('never rests a larger disc on a smaller one, on any frame', () => {
    // The rule of the puzzle, checked over every snapshot rather than only the last: a solver
    // that reached the answer through an illegal position would still finish with a tidy peg C.
    for (const seed of SEEDS) {
      const trace = towerOfHanoi.run(towerOfHanoi.generateInput(seed));
      for (const snapshot of [trace.initial, ...trace.snapshots]) {
        for (let col = 0; col < 3; col++) {
          const peg = pegOf(snapshot, col);
          for (let i = 1; i < peg.length; i++) {
            expect(
              (peg[i] ?? 0) > (peg[i - 1] ?? 0),
              `seed ${seed} peg ${col} reads ${peg.join(',')} from the top`,
            ).toBe(true);
          }
        }
      }
    }
  });

  it('ends with every disc on the last peg, in order', () => {
    for (const seed of SEEDS) {
      const input = towerOfHanoi.generateInput(seed);
      const n = discCount(input);
      const last = lastOf(towerOfHanoi.run(input));
      expect(pegOf(last, 2), `seed ${seed}`).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      expect(pegOf(last, 0), `seed ${seed} leaves A empty`).toEqual([]);
      expect(pegOf(last, 1), `seed ${seed} leaves B empty`).toEqual([]);
    }
  });

  it('takes exactly 2^n - 1 moves, which is the fewest there are', () => {
    // Counting the moves is the only thing that separates this solver from a correct but
    // wasteful one: shuffling a disc back and forth still ends with the tower on peg C.
    for (const seed of SEEDS) {
      const input = towerOfHanoi.generateInput(seed);
      const n = discCount(input);
      const aux = numbers(lastOf(towerOfHanoi.run(input)).auxiliary.cost?.state);
      expect(aux.moves, `seed ${seed}`).toBe(2 ** n - 1);
      expect(aux.moves, `seed ${seed} agrees with the reference`).toBe(optimalMoves(n).length);
      expect(aux.depth, `seed ${seed} recursion depth`).toBe(n + 1);
    }
  });

  it('counts every call it makes, including the empty ones it never draws', () => {
    // The cost panel reports the calls but not how many of them were the silent k === 0 ones,
    // and every one of them has to be accounted for before the comment that waves them away can
    // be checked. The whole panel range is run, not only the three or four discs a seed draws.
    const range = discRange();
    expect(range, 'the panel offers a disc count').toBeDefined();
    const [low, high] = range ?? [1, 0];
    for (let n = low; n <= high; n++) {
      const ref = callCounts(n);
      expect(ref.total, `${n} discs`).toBe(2 ** (n + 1) - 1);
      expect(ref.base, `${n} discs`).toBe(2 ** n);
      const aux = numbers(lastOf(towerOfHanoi.run({ discs: n })).auxiliary.cost?.state);
      expect(aux.calls, `${n} discs`).toBe(ref.total);
      // Every call that is not an empty one moves exactly one disc, so the panel's own two
      // numbers give the count of silent calls without the page having to report it.
      expect((aux.calls ?? 0) - (aux.moves ?? 0), `${n} discs`).toBe(ref.base);
    }
    for (const seed of SEEDS) {
      const input = towerOfHanoi.generateInput(seed);
      const aux = numbers(lastOf(towerOfHanoi.run(input)).auxiliary.cost?.state);
      expect(aux.calls, `seed ${seed}`).toBe(callCounts(discCount(input)).total);
    }
  });

  it('says the empty calls are about half the calls, which is what counting gives', () => {
    // The comment in the `k === 0` branch is the only place the page says how much of the
    // recursion it is choosing not to draw, and a reader checks it against the cost panel in
    // front of them. Counting gives 2ⁿ of 2ⁿ⁺¹ − 1, a hair over a half at every size the panel
    // allows and falling as the puzzle grows; two thirds holds only at one disc, and neither
    // the generator nor the panel can hand this page a one-disc puzzle.
    const range = discRange();
    expect(range, 'the panel offers a disc count').toBeDefined();
    const [low, high] = range ?? [1, 0];
    let widest = 0;
    for (let n = low; n <= high; n++) {
      const { total, base } = callCounts(n);
      const share = base / total;
      widest = Math.max(widest, share);
      expect(share, `${n} discs`).toBeGreaterThan(0.5);
      expect(share, `${n} discs`).toBeLessThan(0.55);
      expect(Math.abs(share - 2 / 3), `${n} discs is nowhere near two thirds`).toBeGreaterThan(0.1);
    }
    expect(widest, 'the panel range is empty').toBeGreaterThan(0);
    const measured = `the empty calls are at most ${(widest * 100).toFixed(1)}% of the calls`;
    const branch = /if \(k === 0\) \{([\s\S]*?)\n\s*stack\.pop\(\);/.exec(hanoiSource);
    const comment = branch?.[1] ?? '';
    expect(comment, 'the k === 0 branch no longer explains why it is silent').toMatch(/\/\//);
    expect(comment, measured).toMatch(/half|1\/2|50%/);
    expect(comment, measured).not.toMatch(/two[ -]thirds|2\/3|66/);
  });

  it('generates a puzzle small enough to watch and big enough to recurse', () => {
    for (let seed = 0; seed <= 15; seed++) {
      const n = discCount(generateHanoi(seed));
      expect(n, `seed ${seed}`).toBeGreaterThanOrEqual(3);
      expect(n, `seed ${seed}`).toBeLessThanOrEqual(4);
    }
  });
});

// ---------------------------------------------------------------------------
// Activity selection
// ---------------------------------------------------------------------------

/** Which activities the page ended up taking, read off the drawing's path cells. */
const chosenIds = (snapshot: GridSnapshot): string[] => {
  const rows = new Set(snapshot.path.map(([row]) => row));
  return [...rows].sort((a, b) => a - b).map((row) => snapshot.rowLabels?.[row] ?? '');
};

describe('Activity selection', () => {
  it('takes as many activities as any schedule can', () => {
    for (const seed of SEEDS) {
      const input = activitySelection.generateInput(seed);
      const list = intervals(input);
      const taken = chosenIds(lastOf(activitySelection.run(input)));
      expect(taken.length, `seed ${seed}`).toBe(bestPossible(list));
      const picked = taken.map((id) => list.find((item) => item.id === id));
      for (let i = 1; i < picked.length; i++) {
        expect(
          (picked[i]?.start ?? 0) >= (picked[i - 1]?.end ?? 0),
          `seed ${seed}: ${taken.join(',')} double-books`,
        ).toBe(true);
      }
    }
  });

  it('generates a timetable where the two plausible wrong rules both do worse', () => {
    // A draw where all three keys agree is a page that shows a greedy rule working and never
    // shows why it is the right key. The page loads at a random seed, so every seed must differ.
    for (let seed = 0; seed <= 15; seed++) {
      const list: Interval[] = intervals(generateActivities(seed));
      const best = greedyPick('earliest finish', list).length;
      expect(best, `seed ${seed} is optimal`).toBe(bestPossible(list));
      expect(greedyPick('earliest start', list).length, `seed ${seed} start`).toBeLessThan(best);
      expect(greedyPick('shortest first', list).length, `seed ${seed} length`).toBeLessThan(best);
    }
  });

  it('reports the three rules against each other', () => {
    for (const seed of SEEDS) {
      const input = activitySelection.generateInput(seed);
      const list = intervals(input);
      const aux = numbers(lastOf(activitySelection.run(input)).auxiliary.picked?.state);
      expect(aux['earliest finish']).toBe(greedyPick('earliest finish', list).length);
      expect(aux['earliest start']).toBe(greedyPick('earliest start', list).length);
      expect(aux['shortest first']).toBe(greedyPick('shortest first', list).length);
    }
  });

  it('narrates each pick against the time the room was free from, not against itself', () => {
    // `item.start >= free` is the whole of the rule, so an acceptance sentence that compares a
    // start against itself shows the reader a comparison that can never fail. Both numbers are
    // checked against a finish time tracked here from the picks the page announces.
    const considered = /^([A-Z]) runs (\d+)\u2013(\d+)\. The room is free from (\d+)\.$/;
    const accepted = /^(\d+) is not before (\d+), so take ([A-Z])\. Free again from (\d+)\.$/;
    let withSlack = 0;
    for (const seed of SEEDS) {
      const trace = activitySelection.run(activitySelection.generateInput(seed));
      let free = 0;
      let picks = 0;
      let pending: Interval | undefined;
      for (const event of trace.events) {
        const message = event.message;
        if (message === undefined) continue;
        const asked = considered.exec(message);
        if (asked !== null) {
          pending = { id: asked[1] ?? '', start: Number(asked[2]), end: Number(asked[3]) };
          expect(Number(asked[4]), `seed ${seed}: ${message}`).toBe(free);
          continue;
        }
        const took = accepted.exec(message);
        if (took === null) continue;
        expect(took[3], `seed ${seed}: ${message}`).toBe(pending?.id);
        expect(Number(took[1]), `seed ${seed}: ${message}`).toBe(pending?.start);
        expect(Number(took[2]), `seed ${seed}: ${message}`).toBe(free);
        expect(Number(took[4]), `seed ${seed}: ${message}`).toBe(pending?.end);
        if ((pending?.start ?? 0) > free) withSlack++;
        free = pending?.end ?? free;
        picks++;
      }
      expect(picks, `seed ${seed} took nothing`).toBeGreaterThan(0);
    }
    // A pick that starts exactly when the room frees up reads the same either way, so the
    // seeds have to include ones that leave the room idle for an hour or two first.
    expect(withSlack, 'no pick is announced with the room already idle').toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Segment intersection
// ---------------------------------------------------------------------------

const reportedCrossings = (trace: Trace<'graph'>): string[] => {
  const said = trace.events.filter((e) => e.message !== undefined).at(-1)?.message ?? '';
  return (said.match(/[a-h]×[a-h]/g) ?? []).sort();
};

describe('Segment intersection', () => {
  it('finds exactly the crossings an every-pair check finds', () => {
    for (const seed of SEEDS) {
      const input = segmentIntersection.generateInput(seed);
      const n = segmentCount(input);
      const trace = segmentIntersection.run(input);
      expect(reportedCrossings(trace), `seed ${seed}`).toEqual(
        allCrossings(generateSegments(n, n)),
      );
    }
  });

  it('only ever tests segments that are neighbours on the sweep line', () => {
    // This is the whole technique, and it is invisible in the answers: testing every pair finds
    // exactly the same crossings and only costs more. The pair tested at a right endpoint is two
    // apart, because the segment between them has not been removed yet.
    for (const seed of SEEDS) {
      const trace = segmentIntersection.run(segmentIntersection.generateInput(seed));
      let status: string[] = [];
      for (let i = 0; i < trace.events.length; i++) {
        const snapshot = trace.snapshots[i] ?? trace.initial;
        const held = snapshot.auxiliary['sweep line']?.state;
        if (Array.isArray(held)) status = held.map((v) => String(v));
        const message = trace.events[i]?.message ?? '';
        const pair = /^([a-h]) and ([a-h]) are neighbours/.exec(message);
        if (!pair) continue;
        const a = status.indexOf(pair[1] ?? '');
        const b = status.indexOf(pair[2] ?? '');
        expect(a, `seed ${seed}: ${pair[1] ?? ''} not on the line`).toBeGreaterThanOrEqual(0);
        expect(b, `seed ${seed}: ${pair[2] ?? ''} not on the line`).toBeGreaterThanOrEqual(0);
        expect(
          Math.abs(a - b),
          `seed ${seed}: ${message} but the line reads ${status.join(',')}`,
        ).toBeLessThanOrEqual(2);
      }
    }
  });

  it('generates segments in general position with something to find', () => {
    for (let seed = 0; seed <= 15; seed++) {
      const n = segmentCount(segmentIntersection.generateInput(seed));
      const list = generateSegments(n, n);
      expect(list.length, `seed ${seed}`).toBe(n);
      expect(generalPosition(list), `seed ${seed}`).toBe(true);
      expect(wellSpaced(list), `seed ${seed} draws no two dots on top of each other`).toBe(true);
      expect(allCrossings(list).length, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect(allCrossings(list).length, `seed ${seed}`).toBeLessThanOrEqual(4);
    }
  });

  it('reports both counts, and does not claim a win it did not get', () => {
    for (const seed of SEEDS) {
      const input = segmentIntersection.generateInput(seed);
      const n = segmentCount(input);
      const trace = segmentIntersection.run(input);
      const aux = numbers(lastOf(trace).auxiliary.cost?.state);
      const k = allCrossings(generateSegments(n, n)).length;
      expect(aux.crossings).toBe(k);
      expect(aux['every pair']).toBe((n * (n - 1)) / 2);
      // Two tests per endpoint event and two per crossing is the bound the method promises.
      expect(aux.tested, `seed ${seed}`).toBeLessThanOrEqual(3 * n + 2 * k);
      const said = trace.events.filter((e) => e.message !== undefined).at(-1)?.message ?? '';
      const won = (aux.tested ?? 0) < (aux['every pair'] ?? 0);
      expect(said, `seed ${seed} describes the comparison it actually got`).toMatch(
        won ? /fewer, because only neighbours/ : /more, and that is the honest answer/,
      );
    }
  });
});
