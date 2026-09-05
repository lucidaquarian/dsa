import { describe, expect, it } from 'vitest';
import { blockedGrid, triangleRows } from '@/algorithms/dp/gridPathInput';
import { rodCutting } from '@/algorithms/dp/rodCutting';
import { targetSum } from '@/algorithms/dp/targetSum';
import { trianglePath } from '@/algorithms/dp/trianglePath';
import { uniquePaths } from '@/algorithms/dp/uniquePaths';
import { describeSnapshot } from '@/engine/describe';
import type { AlgorithmMeta } from '@/engine/registry';
import type { CellRef, GridSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7];

const lastGrid = (trace: Trace<'grid'>): GridSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const result = (s: GridSnapshot): Record<string, number | number[] | string> =>
  s.auxiliary.result?.state as Record<string, number | number[] | string>;
const styleCells = (s: GridSnapshot, style: string): CellRef[] =>
  s.highlights.find((h) => h.style === style)?.cells ?? [];
const messages = (trace: Trace): string => trace.events.map((e) => e.message ?? '').join('\n');

/* ------------------------------------------------------------------ *
 * Independent references. Each is written from the problem statement,
 * by enumerating what the definition talks about, not by rebuilding the
 * table the page under test fills.
 * ------------------------------------------------------------------ */

/** Routes from (r, c) to the bottom-right corner, found by walking every route there is. */
function refRoutes(blocked: readonly (readonly boolean[])[], r = 0, c = 0): number {
  const rows = blocked.length;
  const cols = blocked[0]?.length ?? 0;
  if (blocked[r]?.[c] === true) return 0;
  if (r === rows - 1 && c === cols - 1) return 1;
  let routes = 0;
  if (r + 1 < rows) routes += refRoutes(blocked, r + 1, c);
  if (c + 1 < cols) routes += refRoutes(blocked, r, c + 1);
  return routes;
}

/** Every downward route through a triangle, as (columns, total) pairs. */
function refTriangleRoutes(
  triangle: readonly (readonly number[])[],
): { columns: number[]; total: number }[] {
  const rows = triangle.length;
  const out: { columns: number[]; total: number }[] = [];
  const walk = (r: number, c: number, columns: number[], total: number): void => {
    const value = triangle[r]?.[c] ?? 0;
    const here = [...columns, c];
    const sum = total + value;
    if (r === rows - 1) {
      out.push({ columns: here, total: sum });
      return;
    }
    walk(r + 1, c, here, sum);
    walk(r + 1, c + 1, here, sum);
  };
  if (rows > 0) walk(0, 0, [], 0);
  return out;
}

/** Best revenue for a rod of length n, top-down over the choice of first piece. */
function refRod(prices: readonly number[], n: number): number {
  if (n <= 0) return 0;
  let best = 0;
  for (let piece = 1; piece <= Math.min(n, prices.length); piece++) {
    best = Math.max(best, (prices[piece - 1] ?? 0) + refRod(prices, n - piece));
  }
  return best;
}

/** Sign assignments that hit the target, by trying all 2^n of them. */
function refSignings(values: readonly number[], target: number): number {
  let ways = 0;
  const walk = (i: number, sum: number): void => {
    if (i === values.length) {
      if (sum === target) ways++;
      return;
    }
    walk(i + 1, sum + (values[i] ?? 0));
    walk(i + 1, sum - (values[i] ?? 0));
  };
  walk(0, 0);
  return ways;
}

/* ------------------------------------------------------------------ */

describe('Unique paths with obstacles', () => {
  it('fills every cell with the number of routes that actually reach it', () => {
    for (const seed of SEEDS) {
      const input = uniquePaths.generateInput(seed);
      const blocked = blockedGrid(input);
      const s = lastGrid(uniquePaths.run(input));
      for (let r = 0; r < input.rows; r++) {
        for (let c = 0; c < input.cols; c++) {
          if (blocked[r]?.[c] === true) {
            expect(s.cells[r]?.[c], `seed ${seed} wall (${r}, ${c})`).toBe('X');
            continue;
          }
          // Routes into (r, c) counted on the sub-grid that ends there, from the definition.
          const upTo = blocked.slice(0, r + 1).map((row) => row.slice(0, c + 1));
          expect(s.cells[r]?.[c], `seed ${seed} cell (${r}, ${c})`).toBe(refRoutes(upTo));
        }
      }
      expect(result(s).routes, `seed ${seed} answer`).toBe(refRoutes(blocked));
    }
  });

  it('has at least one obstacle and at least one surviving route on every generated seed', () => {
    for (const seed of SEEDS) {
      const input = uniquePaths.generateInput(seed);
      const blocked = blockedGrid(input);
      const walls = blocked.flat().filter(Boolean).length;
      expect(walls, `seed ${seed} obstacle count`).toBeGreaterThanOrEqual(1);
      expect(refRoutes(blocked), `seed ${seed} route count`).toBeGreaterThan(0);
    }
    // The panel default, which is what a first-time reader sees.
    const fallback = blockedGrid({ rows: 5, cols: 6, seed: 7 });
    expect(fallback.flat().filter(Boolean).length).toBeGreaterThanOrEqual(1);
    expect(refRoutes(fallback)).toBeGreaterThan(0);
  });

  it('marks the obstacles in red and never counts them among the filled cells', () => {
    const input = { rows: 5, cols: 6, seed: 7 };
    const blocked = blockedGrid(input);
    const s = lastGrid(uniquePaths.run(input));
    const key = ([r, c]: CellRef) => `${r},${c}`;
    const walls = new Set(
      blocked
        .flatMap((row, r) => row.map((b, c): [boolean, string] => [b, key([r, c])]))
        .filter(([b]) => b)
        .map(([, k]) => k),
    );
    expect(new Set(styleCells(s, 'error').map(key))).toEqual(walls);
    for (const cell of styleCells(s, 'visited')) expect(walls.has(key(cell))).toBe(false);
    expect(styleCells(s, 'visited')).toHaveLength(input.rows * input.cols - walls.size);
  });
});

describe('Triangle minimum path', () => {
  it('reaches the cheapest total of any downward route', () => {
    for (const seed of SEEDS) {
      const input = trianglePath.generateInput(seed);
      const triangle = triangleRows(input);
      const best = Math.min(...refTriangleRoutes(triangle).map((r) => r.total));
      const s = lastGrid(trianglePath.run(input));
      expect(result(s).total, `seed ${seed}`).toBe(best);
      expect(s.cells[0]?.[0], `seed ${seed} apex`).toBe(best);
    }
  });

  it('reconstructs a real route whose original values add up to the answer', () => {
    for (const seed of SEEDS) {
      const input = trianglePath.generateInput(seed);
      const triangle = triangleRows(input);
      const n = triangle.length;
      const s = lastGrid(trianglePath.run(input));
      const path = s.path;
      expect(path, `seed ${seed} length`).toHaveLength(n);
      expect(path[0], `seed ${seed} start`).toEqual([0, 0]);
      let sum = 0;
      for (const [k, [r, c]] of path.entries()) {
        expect(r, `seed ${seed} row ${k}`).toBe(k);
        if (k > 0) {
          const previous = path[k - 1]?.[1] ?? 0;
          expect(c - previous, `seed ${seed} step ${k}`).toBeGreaterThanOrEqual(0);
          expect(c - previous, `seed ${seed} step ${k}`).toBeLessThanOrEqual(1);
        }
        sum += triangle[r]?.[c] ?? 0;
      }
      expect(sum, `seed ${seed} route total`).toBe(result(s).total);
    }
  });

  it('rewrites the triangle in place, leaving the bottom row alone', () => {
    const input = trianglePath.generateInput(3);
    const triangle = triangleRows(input);
    const n = triangle.length;
    const s = lastGrid(trianglePath.run(input));
    expect(s.cells[n - 1]?.slice(0, n)).toEqual(triangle[n - 1]);
    // Every other cell now holds a total, so it is at least as large as the value it replaced.
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c <= r; c++) {
        expect(Number(s.cells[r]?.[c]), `(${r}, ${c})`).toBeGreaterThan(triangle[r]?.[c] ?? 0);
      }
    }
    // Cells outside the triangle are never written to.
    for (let r = 0; r < n; r++) {
      for (let c = r + 1; c < n; c++) expect(s.cells[r]?.[c]).toBeNull();
    }
  });

  it('generates a triangle whose best route bends both ways on every seed', () => {
    for (const seed of SEEDS) {
      const input = trianglePath.generateInput(seed);
      const triangle = triangleRows(input);
      const routes = refTriangleRoutes(triangle);
      const best = Math.min(...routes.map((r) => r.total));
      const bends = routes
        .filter((r) => r.total === best)
        .some((r) => {
          const steps = r.columns.slice(1).map((c, i) => c - (r.columns[i] ?? 0));
          return steps.includes(0) && steps.includes(1);
        });
      expect(bends, `seed ${seed}: a straight edge is the whole answer`).toBe(true);
    }
  });
});

describe('Rod cutting', () => {
  it('matches a top-down reference at every length, not only the whole rod', () => {
    for (const seed of SEEDS) {
      const input = rodCutting.generateInput(seed);
      const s = lastGrid(rodCutting.run(input));
      for (let len = 0; len <= input.length; len++) {
        expect(s.cells[0]?.[len], `seed ${seed} length ${len}`).toBe(refRod(input.prices, len));
      }
      expect(result(s).revenue, `seed ${seed}`).toBe(refRod(input.prices, input.length));
    }
  });

  it('reports pieces that add to the rod and sell for exactly the reported revenue', () => {
    for (const seed of SEEDS) {
      const input = rodCutting.generateInput(seed);
      const s = lastGrid(rodCutting.run(input));
      const pieces = result(s).pieces as number[];
      expect(
        pieces.reduce((a, b) => a + b, 0),
        `seed ${seed} lengths`,
      ).toBe(input.length);
      const revenue = pieces.reduce((sum, p) => sum + (input.prices[p - 1] ?? 0), 0);
      expect(revenue, `seed ${seed} revenue`).toBe(refRod(input.prices, input.length));
      // The drawn path is the same walk: one cell per remaining length, ending at zero.
      expect(s.path, `seed ${seed} path`).toHaveLength(pieces.length + 1);
      expect(s.path[0]).toEqual([0, input.length]);
      expect(s.path[s.path.length - 1]).toEqual([0, 0]);
    }
  });

  it('generates prices where cutting beats selling the rod whole on every seed', () => {
    for (const seed of SEEDS) {
      const input = rodCutting.generateInput(seed);
      expect(input.length, `seed ${seed} fits the price list`).toBeLessThanOrEqual(
        input.prices.length,
      );
      const uncut = input.prices[input.length - 1] ?? 0;
      expect(refRod(input.prices, input.length), `seed ${seed} beats ${uncut}`).toBeGreaterThan(
        uncut,
      );
      const pieces = result(lastGrid(rodCutting.run(input))).pieces as number[];
      expect(pieces.length, `seed ${seed} cuts at all`).toBeGreaterThanOrEqual(2);
      // Not just "it cuts": eight pieces of length one is a cut, and it is also the one answer
      // that shows none of the choosing. The plan has to use more than one length to be worth
      // watching, and an unconstrained draw produces the flat answer often enough to matter.
      expect(new Set(pieces).size, `seed ${seed} mixes lengths`).toBeGreaterThanOrEqual(2);
    }
    const fallback = { prices: [1, 5, 17, 9, 10], length: 5 };
    expect(refRod(fallback.prices, 5)).toBeGreaterThan(10);
  });
});

describe('Target sum by signs', () => {
  it('counts exactly the sign assignments that hit the target', () => {
    for (const seed of SEEDS) {
      const input = targetSum.generateInput(seed);
      const s = lastGrid(targetSum.run(input));
      expect(result(s).ways, `seed ${seed}`).toBe(refSignings(input.values, input.target));
    }
    // A hand case with a known answer: +1+1+1+1-1, and its four rotations, make 3.
    expect(result(lastGrid(targetSum.run({ values: [1, 1, 1, 1, 1], target: 3 }))).ways).toBe(5);
  });

  it('shows the reduction: the plus group is (total + target) / 2 and the table stops there', () => {
    for (const seed of SEEDS) {
      const input = targetSum.generateInput(seed);
      const total = input.values.reduce((a, b) => a + b, 0);
      const s = lastGrid(targetSum.run(input));
      const positive = (total + input.target) / 2;
      expect(result(s)['plus group'], `seed ${seed}`).toBe(positive);
      expect(s.cols, `seed ${seed} columns`).toBe(positive + 1);
      expect(s.rows, `seed ${seed} rows`).toBe(input.values.length + 1);
      expect(s.cells[input.values.length]?.[positive], `seed ${seed} answer cell`).toBe(
        refSignings(input.values, input.target),
      );
    }
  });

  it('rejects an impossible target by arithmetic, before any table is built', () => {
    // Total 10, target 3: 10 + 3 is odd, so no split of the values can work.
    const odd = targetSum.run({ values: [1, 2, 3, 4], target: 3 });
    const oddLast = lastGrid(odd);
    expect(refSignings([1, 2, 3, 4], 3)).toBe(0);
    expect(result(oddLast).ways).toBe(0);
    expect(oddLast.rows).toBe(1);
    expect(messages(odd)).toContain('parity');
    // Total 10, target 12: outside the range any signing can reach.
    const far = targetSum.run({ values: [1, 2, 3, 4], target: 12 });
    expect(result(lastGrid(far)).ways).toBe(0);
    expect(lastGrid(far).rows).toBe(1);
    expect(messages(far)).toContain('outside that range');
  });

  it('generates a target that survives both checks and has more than one signing', () => {
    for (const seed of SEEDS) {
      const input = targetSum.generateInput(seed);
      const total = input.values.reduce((a, b) => a + b, 0);
      expect(Math.abs(input.target), `seed ${seed} range`).toBeLessThanOrEqual(total);
      expect((total + input.target) % 2, `seed ${seed} parity`).toBe(0);
      expect(refSignings(input.values, input.target), `seed ${seed} ways`).toBeGreaterThanOrEqual(
        2,
      );
    }
    const fallback = { values: [3, 5, 4, 8], target: 4 };
    expect(refSignings(fallback.values, fallback.target)).toBeGreaterThanOrEqual(2);
  });
});

describe('lines, determinism, and narration', () => {
  const pages = [uniquePaths, trianglePath, rodCutting, targetSum] as AlgorithmMeta[];

  it('references only real, executable source lines', () => {
    for (const meta of pages) {
      for (const seed of SEEDS) expectValidLineReferences(meta, meta.run(meta.generateInput(seed)));
    }
    // Degenerate shapes still have to point at code that exists.
    expectValidLineReferences(uniquePaths, uniquePaths.run({ rows: 1, cols: 1, seed: 1 }));
    expectValidLineReferences(trianglePath, trianglePath.run({ rows: 1, seed: 1 }));
    expectValidLineReferences(rodCutting, rodCutting.run({ prices: [4], length: 3 }));
    expectValidLineReferences(targetSum, targetSum.run({ values: [5], target: 4 }));
  });

  it('produces an identical trace for the same input', () => {
    for (const meta of pages) {
      for (const seed of SEEDS) {
        const input = meta.generateInput(seed);
        expect(JSON.stringify(meta.run(input).events), meta.id).toBe(
          JSON.stringify(meta.run(input).events),
        );
      }
    }
  });

  it('ends with no live pointers and says something new about the final table', () => {
    for (const meta of pages) {
      for (const seed of SEEDS) {
        const trace = meta.run(meta.generateInput(seed)) as Trace<'grid'>;
        const last = lastGrid(trace);
        expect(last.pointers, `${meta.id} seed ${seed}`).toEqual({});
        expect(describeSnapshot('grid', last), `${meta.id} seed ${seed} says nothing new`).not.toBe(
          describeSnapshot('grid', trace.initial),
        );
      }
    }
  });

  it('never writes a count of one with a plural noun', () => {
    const nouns = [
      'cells',
      'ways',
      'values',
      'steps',
      'rows',
      'cuts',
      'moves',
      'routes',
      'pieces',
      'subsets',
      'lengths',
      'columns',
    ];
    const bad = new RegExp(`\\b1 (${nouns.join('|')})\\b`);
    for (const meta of pages) {
      for (const seed of SEEDS) {
        for (const line of messages(meta.run(meta.generateInput(seed))).split('\n')) {
          expect(bad.test(line), `${meta.id} seed ${seed}: ${line}`).toBe(false);
        }
      }
    }
    // The shapes that force the singular through every narration branch.
    expect(bad.test(messages(uniquePaths.run({ rows: 1, cols: 2, seed: 1 })))).toBe(false);
    expect(bad.test(messages(trianglePath.run({ rows: 1, seed: 1 })))).toBe(false);
    expect(bad.test(messages(rodCutting.run({ prices: [4], length: 1 })))).toBe(false);
    expect(bad.test(messages(targetSum.run({ values: [4], target: 4 })))).toBe(false);
  });

  it('keeps every row label short enough for the 22px label column', () => {
    for (const meta of pages) {
      for (const seed of SEEDS) {
        const trace = meta.run(meta.generateInput(seed)) as Trace<'grid'>;
        for (const label of lastGrid(trace).rowLabels ?? []) {
          expect(label.length, `${meta.id}: "${label}"`).toBeLessThanOrEqual(4);
        }
      }
    }
  });

  /**
   * The catalogue-wide checks in tests/engine only reach these pages once they are registered,
   * and a page that trips one of them is found much later. They are cheap enough to run here.
   */
  it('produces a snapshot description that is speakable at both ends of every run', () => {
    for (const meta of pages) {
      for (const seed of SEEDS) {
        const trace = meta.run(meta.generateInput(seed)) as Trace<'grid'>;
        for (const snapshot of [trace.initial, lastGrid(trace)]) {
          const text = describeSnapshot('grid', snapshot);
          expect(text.length, meta.id).toBeGreaterThan(0);
          expect(text.endsWith('.'), `${meta.id}: ${text}`).toBe(true);
          expect(text, meta.id).not.toContain('undefined');
          expect(text, meta.id).not.toContain('NaN');
        }
      }
    }
  });

  /** Every shape the input panel can produce, since the sliders are not limited to the seeds. */
  it('survives every shape the input schema allows', () => {
    for (let rows = 1; rows <= 7; rows++) {
      for (let cols = 1; cols <= 7; cols++) {
        const input = { rows, cols, seed: rows * 31 + cols };
        expectValidLineReferences(uniquePaths, uniquePaths.run(input));
      }
    }
    for (let rows = 1; rows <= 7; rows++) {
      const trace = trianglePath.run({ rows, seed: rows + 11 });
      expect(lastGrid(trace).rows, `triangle of ${rows}`).toBe(rows);
      expectValidLineReferences(trianglePath, trace);
    }
    for (let k = 1; k <= 8; k++) {
      const prices = Array.from({ length: k }, (_, i) => ((i * 7) % 23) + 1);
      for (let length = 1; length <= 8; length++) {
        const trace = rodCutting.run({ prices, length });
        const pieces = result(lastGrid(trace)).pieces as number[];
        expect(
          pieces.reduce((a, b) => a + b, 0),
          `k ${k} length ${length}`,
        ).toBe(length);
        expectValidLineReferences(rodCutting, trace);
      }
    }
    for (let n = 1; n <= 6; n++) {
      const values = Array.from({ length: n }, (_, i) => (i % 4) + 1);
      for (let target = -12; target <= 12; target++) {
        const trace = targetSum.run({ values, target });
        expect(result(lastGrid(trace)).ways, `n ${n} target ${target}`).toBe(
          refSignings(values, target),
        );
        expectValidLineReferences(targetSum, trace);
      }
    }
  });
});
