import { describe, expect, it } from 'vitest';
import { mosAlgorithm } from '@/algorithms/arrays/mosAlgorithm';
import {
  blockSize,
  parseQueries,
  type Query,
  type SparseInput,
} from '@/algorithms/arrays/blockInput';
import { sqrtDecomposition } from '@/algorithms/arrays/sqrtDecomposition';
import { orderStatisticsTree } from '@/algorithms/trees/orderStatisticsTree';
import { sparseTable } from '@/algorithms/trees/sparseTable';
import { describeSnapshot } from '@/engine/describe';
import type { AlgorithmMeta } from '@/engine/registry';
import type {
  ArraySnapshot,
  CellRef,
  GridSnapshot,
  Trace,
  TracedKind,
  TreeSnapshot,
} from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [1, 2, 3, 4, 5];

const lastOf = <K extends TracedKind>(trace: Trace<K>) => trace.snapshots.at(-1) ?? trace.initial;

function auxOf(
  auxiliary: Record<string, { state: unknown }>,
  name: string,
): Record<string, unknown> {
  const state = auxiliary[name]?.state;
  expect(state, `auxiliary ${name}`).toBeTruthy();
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
}

function auxList(auxiliary: Record<string, { state: unknown }>, name: string): string[] {
  const state = auxiliary[name]?.state;
  expect(Array.isArray(state), `auxiliary ${name} is a list`).toBe(true);
  return Array.isArray(state) ? state.map((v) => String(v)) : [];
}

/** ---- plain references, written from the definitions, sharing nothing with the pages ---- */

function scanMin(values: readonly number[], from: number, to: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = from; i <= to; i++) best = Math.min(best, values[i] ?? Number.POSITIVE_INFINITY);
  return best;
}

function scanSum(values: readonly number[], from: number, to: number): number {
  let total = 0;
  for (let i = from; i <= to; i++) total += values[i] ?? 0;
  return total;
}

function scanDistinct(values: readonly number[], from: number, to: number): number {
  const seen = new Set<number>();
  for (let i = from; i <= to; i++) seen.add(values[i] ?? 0);
  return seen.size;
}

/** ⌈√n⌉ worked out without a square root, so the pages' own arithmetic is not the yardstick. */
function ceilSqrt(n: number): number {
  let b = 1;
  while (b * b < n) b++;
  return b;
}

/**
 * The catalogue-wide invariants the engine suite only applies to registered pages, replicated
 * here so a page cannot be handed over broken and only fail after registration.
 */
function expectPageInvariants<K extends TracedKind, I>(meta: AlgorithmMeta<K, I>): void {
  const trace = meta.run(meta.generateInput(3));
  expect(
    describeSnapshot(trace.structure, lastOf(trace)),
    `${meta.id} says the same thing at both ends`,
  ).not.toBe(describeSnapshot(trace.structure, trace.initial));
  for (const snapshot of [trace.initial, lastOf(trace)]) {
    const text = describeSnapshot(trace.structure, snapshot);
    expect(text.length, meta.id).toBeGreaterThan(0);
    expect(text.endsWith('.'), `${meta.id}: ${text}`).toBe(true);
    expect(text, meta.id).not.toMatch(/undefined|NaN/);
  }
  const singular =
    /\b1 (blocks|cells|edges|keys|levels|moves|nodes|numbers|queries|questions|reads|rows|steps|values)\b/;
  for (const seed of SEEDS) {
    const run = meta.run(meta.generateInput(seed));
    for (const event of run.events) {
      const message = event.message ?? '';
      expect(singular.test(message), `${meta.id}: ${message}`).toBe(false);
      expect(message, meta.id).not.toMatch(/undefined|NaN/);
      if (message !== '') expect(message.endsWith('.'), `${meta.id}: ${message}`).toBe(true);
    }
    expectValidLineReferences(meta, run);
  }
  // Same seed, same input, same trace: two independent runs, compared whole.
  expect(JSON.stringify(meta.generateInput(4))).toBe(JSON.stringify(meta.generateInput(4)));
  const input = meta.generateInput(4);
  expect(JSON.stringify(meta.run(input).events)).toBe(JSON.stringify(meta.run(input).events));
}

/** Cells carrying a highlight of one style, in the snapshot's own order. */
const styledCells = (snapshot: GridSnapshot, style: string): CellRef[] =>
  snapshot.highlights.filter((h) => h.style === style).flatMap((h) => h.cells);

const styledIds = (snapshot: TreeSnapshot, style: string): string[] =>
  snapshot.highlights.filter((h) => h.style === style).flatMap((h) => h.ids);

describe('Sparse table', () => {
  const finalGrid = (seed: number) => lastOf(sparseTable.run(sparseTable.generateInput(seed)));

  it('fills every cell with the smallest value in the block that cell names', () => {
    for (const seed of SEEDS) {
      const input = sparseTable.generateInput(seed);
      const grid = finalGrid(seed);
      const n = input.values.length;
      const K = Math.floor(Math.log2(n));
      expect(grid.rows, `seed ${seed}`).toBe(K + 1);
      for (let k = 0; k <= K; k++) {
        for (let i = 0; i < n; i++) {
          const cell = grid.cells[k]?.[i] ?? null;
          if (i + Math.pow(2, k) <= n) {
            // Checked against a plain scan of [i, i + 2^k), not only the queried range: a table
            // that were right on one span and wrong elsewhere would pass a query-only test.
            expect(cell, `seed ${seed} cell (${k}, ${i})`).toBe(
              scanMin(input.values, i, i + Math.pow(2, k) - 1),
            );
          } else {
            expect(cell, `seed ${seed} cell (${k}, ${i}) should not exist`).toBeNull();
          }
        }
      }
    }
  });

  it('answers the range minimum a plain scan gives', () => {
    for (const seed of SEEDS) {
      const input = sparseTable.generateInput(seed);
      const query = auxOf(finalGrid(seed).auxiliary, 'query');
      expect(query.minimum, `seed ${seed}`).toBe(
        scanMin(input.values, input.queryFrom, input.queryTo),
      );
      expect(query.span, `seed ${seed}`).toBe(`${input.queryFrom}–${input.queryTo}`);
    }
  });

  it('reads exactly two blocks that overlap and together cover the range exactly', () => {
    for (const seed of SEEDS) {
      const input = sparseTable.generateInput(seed);
      const { queryFrom: l, queryTo: r } = input;
      // Derived here from the definition of the query, not read back off the page.
      const k = Math.floor(Math.log2(r - l + 1));
      const size = Math.pow(2, k);
      const second = r - size + 1;
      const read = styledCells(finalGrid(seed), 'found');
      expect(read, `seed ${seed}: not two blocks`).toEqual([
        [k, l],
        [k, second],
      ]);

      const first: [number, number] = [l, l + size - 1];
      const other: [number, number] = [second, r];
      expect(Math.min(first[0], other[0]), `seed ${seed}: left end`).toBe(l);
      expect(Math.max(first[1], other[1]), `seed ${seed}: right end`).toBe(r);
      // Overlapping, not merely adjacent: the second block starts before the first one ends.
      expect(other[0], `seed ${seed}: blocks do not overlap`).toBeLessThanOrEqual(first[1]);
      // And nothing outside the range is read.
      expect(first[1], `seed ${seed}: first block overruns`).toBeLessThanOrEqual(r);
      expect(other[0], `seed ${seed}: second block underruns`).toBeGreaterThanOrEqual(l);
    }
  });

  it('shows those same two blocks double counting when the operation is addition', () => {
    for (const seed of SEEDS) {
      const input = sparseTable.generateInput(seed);
      const { queryFrom: l, queryTo: r } = input;
      const k = Math.floor(Math.log2(r - l + 1));
      const size = Math.pow(2, k);
      const second = r - size + 1;
      const overlapped = scanSum(input.values, second, l + size - 1);
      const truth = scanSum(input.values, l, r);
      const check = auxOf(finalGrid(seed).auxiliary, 'sum check');
      expect(check['the span truly'], `seed ${seed}`).toBe(truth);
      // The two blocks add up to the truth plus the shared stretch, counted a second time.
      expect(check['the two blocks add to'], `seed ${seed}`).toBe(truth + overlapped);
      expect(
        overlapped,
        `seed ${seed}: nothing shared, so nothing to double count`,
      ).toBeGreaterThan(0);
      expect(check['the two blocks add to'], `seed ${seed}`).not.toBe(truth);
    }
  });

  /**
   * The build recounted straight from the definition: row 0 is the array copied in, and every
   * cell above it is one comparison of two cells in the row below. Nothing here is read off the
   * page, so the page's own figures have an independent yardstick.
   */
  function recountBuild(values: readonly number[]): {
    cells: number;
    rows: number;
    comparisons: number;
  } {
    const n = values.length;
    const table: number[][] = [values.slice()];
    let comparisons = 0;
    for (let k = 1; k <= Math.floor(Math.log2(n)); k++) {
      const below = table[k - 1] ?? [];
      const half = 1 << (k - 1);
      const row: number[] = [];
      for (let i = 0; i + (1 << k) <= n; i++) {
        row.push(Math.min(below[i] ?? 0, below[i + half] ?? 0));
        comparisons++;
      }
      table.push(row);
    }
    return {
      cells: table.reduce((total, row) => total + row.length, 0),
      rows: table.length,
      comparisons,
    };
  }

  it('closes the build with the comparisons it made, not with every cell it holds', () => {
    const handMade = (n: number): SparseInput => ({
      values: Array.from({ length: n }, (_, i) => ((i * 7) % 13) + 1),
      queryFrom: 0,
      // A span whose length is a power of two makes the two blocks coincide, which the generator
      // deliberately avoids; the hand-made spans stay off that case too.
      queryTo: (n & (n - 1)) === 0 ? n - 2 : n - 1,
    });
    // Every seed generates the same SPARSE_SIZE.default = 12 values, so a seed-only pin would
    // only ever check one n. The hand-made lengths are what would catch an off-by-one in
    // "the cells above row 0" that n = 12 alone could hide.
    const cases: { label: string; input: SparseInput }[] = [
      ...[1, 4, 9].map((seed) => ({
        label: `seed ${seed}`,
        input: sparseTable.generateInput(seed),
      })),
      ...[5, 7, 8, 16].map((n) => ({ label: `n = ${n}`, input: handMade(n) })),
    ];

    for (const { label, input } of cases) {
      const expected = recountBuild(input.values);
      const messages = sparseTable.run(input).events.map((e) => e.message ?? '');

      const closing = messages.filter((m) => m.startsWith('The table is done'));
      expect(closing.length, `sparse-table ${label}: one closing step`).toBe(1);
      // The closing sentence has to count the comparisons apart from the cells: row 0 is the
      // array copied in and costs nothing, so a sentence claiming every cell was filled by one
      // comparison overstates the build by n. Parsed rather than compared whole, so rewording
      // the prose around the figures does not fail here.
      const said = /\b(\d+) cells? across (\d+) rows?\b[\s\S]*?\b(\d+) cells? above it\b/.exec(
        closing[0] ?? '',
      );
      expect(said, `sparse-table ${label}: ${closing[0] ?? '(no closing step)'}`).not.toBeNull();
      const cells = Number(said?.[1]);
      const rows = Number(said?.[2]);
      const comparisons = Number(said?.[3]);

      expect(cells, `sparse-table ${label}: cells`).toBe(expected.cells);
      expect(rows, `sparse-table ${label}: rows`).toBe(expected.rows);
      expect(comparisons, `sparse-table ${label}: comparisons`).toBe(expected.comparisons);
      // Both halves of the claim again, stated without the parsed figures: the comparisons are
      // the cells less row 0, and so are strictly fewer than the cells.
      expect(comparisons, `sparse-table ${label}: comparisons are the cells above row 0`).toBe(
        expected.cells - input.values.length,
      );
      expect(comparisons, `sparse-table ${label}: row 0 charged as comparisons`).toBeLessThan(
        cells,
      );

      // And the figure it closes with has to be the number of comparisons it actually narrated,
      // every one of them, not a count derived from a formula that drifted from the loop.
      const compared = messages.filter((m) => m.includes('wants the smallest of'));
      expect(compared.length, `sparse-table ${label}: narrated comparisons`).toBe(
        expected.comparisons,
      );
    }
  });

  it('keeps its grid labels short enough for the renderer to draw', () => {
    const grid = finalGrid(1);
    for (const label of grid.rowLabels ?? []) expect(label.length, label).toBeLessThanOrEqual(4);
    for (const label of grid.colLabels ?? []) expect(label.length, label).toBeLessThanOrEqual(4);
  });

  it('references executable lines, is deterministic, and keeps the catalogue invariants', () => {
    expectPageInvariants(sparseTable);
  });
});

describe('Sqrt decomposition', () => {
  const blocksOf = (snapshot: ArraySnapshot): [number, number][] =>
    Object.entries(snapshot.ranges)
      .filter(([name]) => /^b\d+$/.test(name))
      .sort((a, b) => Number(a[0].slice(1)) - Number(b[0].slice(1)))
      .map(([, span]) => [span[0], span[1]]);

  it('splits the array into blocks of about the square root of its length', () => {
    for (const seed of SEEDS) {
      const input = sqrtDecomposition.generateInput(seed);
      const n = input.values.length;
      const b = ceilSqrt(n);
      const spans = blocksOf(lastOf(sqrtDecomposition.run(input)));
      expect(spans.length, `seed ${seed}: block count`).toBe(Math.ceil(n / b));
      // Every block but the last is exactly ⌈√n⌉ wide, and the blocks tile the array.
      let at = 0;
      for (const [from, to] of spans) {
        expect(from, `seed ${seed}: gap at ${from}`).toBe(at);
        expect(to - from + 1, `seed ${seed}: block width`).toBeLessThanOrEqual(b);
        at = to + 1;
      }
      expect(at, `seed ${seed}: blocks do not reach the end`).toBe(n);
      expect(b * b, `seed ${seed}: b is at least √n`).toBeGreaterThanOrEqual(n);
      expect((b - 1) * (b - 1), `seed ${seed}: b is no larger than it needs to be`).toBeLessThan(n);
    }
  });

  it('stores each block total as a plain scan of that block gives it', () => {
    for (const seed of SEEDS) {
      const input = sqrtDecomposition.generateInput(seed);
      const last = lastOf(sqrtDecomposition.run(input));
      const totals = auxList(last.auxiliary, 'blocks').map(Number);
      const spans = blocksOf(last);
      expect(totals.length, `seed ${seed}`).toBe(spans.length);
      spans.forEach(([from, to], j) => {
        expect(totals[j], `seed ${seed} block ${j}`).toBe(scanSum(input.values, from, to));
      });
    }
  });

  it('answers the range sum a plain scan gives', () => {
    for (const seed of SEEDS) {
      const input = sqrtDecomposition.generateInput(seed);
      const query = auxOf(lastOf(sqrtDecomposition.run(input)).auxiliary, 'query');
      expect(query.answer, `seed ${seed}`).toBe(
        scanSum(input.values, input.queryFrom, input.queryTo),
      );
    }
  });

  it('touches O(√n) blocks and cells per query, and never more than a plain scan reads', () => {
    for (const seed of SEEDS) {
      const input = sqrtDecomposition.generateInput(seed);
      const n = input.values.length;
      const b = ceilSqrt(n);
      const query = auxOf(lastOf(sqrtDecomposition.run(input)).auxiliary, 'query');
      const reads = Number(query['blocks taken']) + Number(query['cells read']);
      // Under a block's width at each ragged end, and under ⌈n/b⌉ whole blocks between them.
      expect(reads, `seed ${seed}`).toBeLessThanOrEqual(2 * (b - 1) + Math.ceil(n / b));
      expect(reads, `seed ${seed}: no better than scanning`).toBeLessThan(
        Number(query['a plain scan']),
      );
    }
  });

  it('really is near 2√n on the span that makes both ends ragged', () => {
    const n = 16;
    const b = ceilSqrt(n);
    const values = Array.from({ length: n }, (_, i) => i + 1);
    // Starting one past a block boundary and ending one short of one is the worst a query does.
    const query = auxOf(
      lastOf(sqrtDecomposition.run({ values, queryFrom: 1, queryTo: n - 2 })).auxiliary,
      'query',
    );
    const reads = Number(query['blocks taken']) + Number(query['cells read']);
    expect(query.answer).toBe(scanSum(values, 1, n - 2));
    expect(reads).toBeGreaterThanOrEqual(2 * b - 2);
    expect(reads).toBeLessThanOrEqual(2 * b + 1);
    expect(Number(query['blocks taken'])).toBe(Math.ceil(n / b) - 2);
    expect(Number(query['cells read'])).toBe(2 * (b - 1));
  });

  it('references executable lines, is deterministic, and keeps the catalogue invariants', () => {
    expectPageInvariants(sqrtDecomposition);
  });
});

describe("Mo's algorithm", () => {
  /** Block-then-right-end, worked out here from the definition rather than read off the page. */
  function expectedOrder(queries: Query[], n: number): number[] {
    const b = ceilSqrt(n);
    return queries
      .map((_, i) => i)
      .sort((x, y) => {
        const qx = queries[x] ?? { from: 0, to: 0 };
        const qy = queries[y] ?? { from: 0, to: 0 };
        return Math.floor(qx.from / b) - Math.floor(qy.from / b) || qx.to - qy.to;
      });
  }

  /** The order the page actually worked in, read back out of the narration. */
  function takenOrder(trace: Trace<'array'>): number[] {
    const out: number[] = [];
    for (const event of trace.events) {
      const m = /^Query #(\d+),/.exec(event.message ?? '');
      if (m) out.push(Number(m[1]));
    }
    return out;
  }

  it('answers every query correctly and leaves the answers in the order they were asked', () => {
    for (const seed of SEEDS) {
      const input = mosAlgorithm.generateInput(seed);
      const queries = parseQueries(input.queries, input.values.length);
      const answers = auxList(lastOf(mosAlgorithm.run(input)).auxiliary, 'answers');
      expect(answers.length, `seed ${seed}`).toBe(queries.length);
      queries.forEach((q, i) => {
        // Slot i must hold the answer to the query asked at position i, not the i-th answered.
        expect(answers[i], `seed ${seed} slot ${i}`).toBe(
          `${q.from}–${q.to}: ${scanDistinct(input.values, q.from, q.to)}`,
        );
      });
    }
  });

  it('works through the queries in block-then-right-end order, not the order asked', () => {
    let reordered = 0;
    for (const seed of SEEDS) {
      const input = mosAlgorithm.generateInput(seed);
      const queries = parseQueries(input.queries, input.values.length);
      const asked = queries.map((_, i) => i);
      const taken = takenOrder(mosAlgorithm.run(input));
      expect(taken, `seed ${seed}`).toEqual(expectedOrder(queries, input.values.length));
      if (JSON.stringify(taken) !== JSON.stringify(asked)) reordered++;
    }
    // Otherwise the test above would be checking nothing: the answers would already be in place.
    expect(reordered, 'no seed reordered anything').toBeGreaterThan(0);
  });

  it('costs far fewer pointer moves than answering each query with its own scan', () => {
    for (const seed of SEEDS) {
      const input = mosAlgorithm.generateInput(seed);
      const cost = auxOf(lastOf(mosAlgorithm.run(input)).auxiliary, 'cost');
      const moves = Number(cost['pointer moves']);
      const naive = Number(cost['a scan each would read']);
      expect(naive, `seed ${seed}`).toBe(
        parseQueries(input.queries, input.values.length).reduce(
          (sum, q) => sum + (q.to - q.from + 1),
          0,
        ),
      );
      expect(cost['block width'], `seed ${seed}`).toBe(ceilSqrt(input.values.length));
      // Answering correctly is not the point — a scan per query also answers correctly. The
      // ordering is only worth anything if it makes the window cheaper than the scans it replaces.
      expect(
        moves * 2,
        `seed ${seed}: ${moves} moves against ${naive} scanned`,
      ).toBeLessThanOrEqual(naive);
    }
    // Wider sweep with a looser margin: no seed may let the window drift towards a plain scan.
    for (let seed = 1; seed <= 25; seed++) {
      const input = mosAlgorithm.generateInput(seed);
      const cost = auxOf(lastOf(mosAlgorithm.run(input)).auxiliary, 'cost');
      const moves = Number(cost['pointer moves']);
      const naive = Number(cost['a scan each would read']);
      expect(moves * 1.7, `seed ${seed}`).toBeLessThanOrEqual(naive);
    }
  });

  it('never points past either end of the array while the window is empty', () => {
    const trace = mosAlgorithm.run(mosAlgorithm.generateInput(2));
    const n = trace.initial.elements.length;
    for (const snapshot of trace.snapshots) {
      for (const index of Object.values(snapshot.pointers)) {
        expect(index, 'pointer out of bounds').toBeGreaterThanOrEqual(0);
        expect(index, 'pointer out of bounds').toBeLessThan(n);
      }
    }
  });

  it('references executable lines, is deterministic, and keeps the catalogue invariants', () => {
    expectPageInvariants(mosAlgorithm);
  });
});

describe('Order-statistics tree', () => {
  /** Subtree sizes recounted from the drawn shape alone. */
  function recount(snapshot: TreeSnapshot, id: string | null): number {
    if (id === null) return 0;
    const node = snapshot.nodes[id];
    if (!node) return 0;
    return 1 + recount(snapshot, node.left) + recount(snapshot, node.right);
  }

  const storedSize = (snapshot: TreeSnapshot, id: string | null): number =>
    id === null ? 0 : Number(snapshot.nodes[id]?.meta.s ?? 0);

  /** A size-based descent written here, driven only by the numbers the page stored. */
  function selectBySizes(snapshot: TreeSnapshot, k: number): number {
    let id = snapshot.root;
    let want = k;
    while (id !== null) {
      const node = snapshot.nodes[id];
      if (!node) break;
      const left = storedSize(snapshot, node.left);
      if (want === left + 1) return Number(node.value);
      if (want <= left) id = node.left;
      else {
        want -= left + 1;
        id = node.right;
      }
    }
    return Number.NaN;
  }

  function rankBySizes(snapshot: TreeSnapshot, key: number): number {
    let id = snapshot.root;
    let before = 0;
    while (id !== null) {
      const node = snapshot.nodes[id];
      if (!node) break;
      const value = Number(node.value);
      const left = storedSize(snapshot, node.left);
      if (key === value) return before + left + 1;
      if (key < value) id = node.left;
      else {
        before += left + 1;
        id = node.right;
      }
    }
    return Number.NaN;
  }

  it('stores on every node the number of keys a recount of its subtree finds', () => {
    for (const seed of SEEDS) {
      const input = orderStatisticsTree.generateInput(seed);
      const last = lastOf(orderStatisticsTree.run(input));
      expect(Object.keys(last.nodes).length, `seed ${seed}`).toBe(input.values.length);
      for (const node of Object.values(last.nodes)) {
        expect(storedSize(last, node.id), `seed ${seed} node ${String(node.value)}`).toBe(
          recount(last, node.id),
        );
      }
      expect(storedSize(last, last.root), `seed ${seed} root`).toBe(input.values.length);
    }
  });

  it('selects the k-th smallest for every k, matching the sorted keys', () => {
    for (const seed of SEEDS) {
      const input = orderStatisticsTree.generateInput(seed);
      const sorted = [...input.values].sort((a, b) => a - b);
      const last = lastOf(orderStatisticsTree.run(input));
      for (let k = 1; k <= sorted.length; k++) {
        expect(selectBySizes(last, k), `seed ${seed} select ${k}`).toBe(sorted[k - 1]);
      }
      const select = auxOf(last.auxiliary, 'select');
      expect(select.k, `seed ${seed}`).toBe(input.k);
      expect(select['k-th smallest'], `seed ${seed}`).toBe(sorted[input.k - 1]);
      // A descent, not a walk: fewer nodes read than there are keys, once the tree has depth.
      expect(Number(select['nodes read']), `seed ${seed}`).toBeLessThanOrEqual(sorted.length);
    }
  });

  it('ranks a key as the inverse of selecting it, for every position', () => {
    for (const seed of SEEDS) {
      const input = orderStatisticsTree.generateInput(seed);
      const sorted = [...input.values].sort((a, b) => a - b);
      const last = lastOf(orderStatisticsTree.run(input));
      for (let k = 1; k <= sorted.length; k++) {
        expect(rankBySizes(last, selectBySizes(last, k)), `seed ${seed} rank of select ${k}`).toBe(
          k,
        );
      }
      const rank = auxOf(last.auxiliary, 'rank');
      expect(rank.key, `seed ${seed}`).toBe(input.rankOf);
      expect(rank.rank, `seed ${seed}`).toBe(sorted.indexOf(input.rankOf) + 1);
    }
  });

  it('marks the selected node and keeps every meta label short enough to draw', () => {
    const input = orderStatisticsTree.generateInput(1);
    const last = lastOf(orderStatisticsTree.run(input));
    const sorted = [...input.values].sort((a, b) => a - b);
    const found = styledIds(last, 'found');
    expect(found.length).toBe(1);
    expect(Number(last.nodes[found[0] ?? '']?.value)).toBe(sorted[input.k - 1]);
    for (const node of Object.values(last.nodes)) {
      for (const [key, value] of Object.entries(node.meta)) {
        expect(`${key}=${String(value)}`.length, `${key}=${String(value)}`).toBeLessThanOrEqual(4);
      }
    }
  });

  it('references executable lines, is deterministic, and keeps the catalogue invariants', () => {
    expectPageInvariants(orderStatisticsTree);
  });
});

describe('shared block helpers', () => {
  it('agrees with a square root worked out by counting', () => {
    for (let n = 1; n <= 64; n++) expect(blockSize(n), `n = ${n}`).toBe(ceilSqrt(n));
  });

  it('drops query text that does not parse or falls outside the array', () => {
    expect(parseQueries('0-3, 2-9, oops, 5-2, 1-4', 8)).toEqual([
      { from: 0, to: 3 },
      { from: 1, to: 4 },
    ]);
  });
});
