import { describe, expect, it } from 'vitest';
import { bitMaskOps } from '@/algorithms/bits/bitMaskOps';
import { bitOperations } from '@/algorithms/bits/bitOperations';
import { bitTricks } from '@/algorithms/bits/bitTricks';
import { countSetBits } from '@/algorithms/bits/countSetBits';
import { bitmaskSubsets } from '@/algorithms/bits/bitmaskSubsets';
import { bitsetOperations } from '@/algorithms/bits/bitsetOperations';
import { ACTIONS, OPS, SET_OPS, TRICKS, UNIVERSE, WIDTH } from '@/algorithms/bits/input';
import type { CellRef, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastOf = (trace: Trace<'grid'>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const result = (value: unknown): Record<string, unknown> =>
  (value ?? {}) as Record<string, unknown>;

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

/**
 * An independent reference for a row of bit cells: build the number back up from the drawn
 * columns by their place values, rather than comparing bit against bit.
 */
function readRow(cells: readonly (number | string | null)[] | undefined): number {
  let value = 0;
  for (let i = 0; i < WIDTH; i++) value += Number(cells?.[i] ?? 0) * 2 ** (WIDTH - 1 - i);
  return value;
}

describe('Binary representation and bitwise operators', () => {
  it('draws a bottom row that reads back as the operator applied by hand', () => {
    for (const seed of SEEDS) {
      const input = bitOperations.generateInput(seed);
      const cells = lastOf(bitOperations.run(input)).cells;
      const expected =
        input.op === 'AND'
          ? input.a & input.b
          : input.op === 'OR'
            ? input.a | input.b
            : input.op === 'XOR'
              ? input.a ^ input.b
              : input.op === 'NOT a'
                ? 255 - input.a
                : input.op === 'a << 1'
                  ? (input.a * 2) % 256
                  : Math.floor(input.a / 2);
      const out = cells.length === 3 ? cells[2] : cells[1];
      expect(readRow(out), `seed ${String(seed)} op ${input.op}`).toBe(expected);
    }
  });

  it('draws the operands themselves, so the top rows are not decoration', () => {
    for (const seed of SEEDS) {
      const input = bitOperations.generateInput(seed);
      const cells = lastOf(bitOperations.run(input)).cells;
      expect(readRow(cells[0]), `seed ${String(seed)}`).toBe(input.a);
      if (cells.length === 3) expect(readRow(cells[1])).toBe(input.b);
    }
  });

  it('handles every operator, not only the ones the seeds happen to pick', () => {
    for (const op of OPS) {
      const cells = lastOf(bitOperations.run({ a: 180, b: 92, op })).cells;
      const out = cells.length === 3 ? cells[2] : cells[1];
      const expected =
        op === 'AND'
          ? 180 & 92
          : op === 'OR'
            ? 180 | 92
            : op === 'XOR'
              ? 180 ^ 92
              : op === 'NOT a'
                ? 75
                : op === 'a << 1'
                  ? 104
                  : 90;
      expect(readRow(out), op).toBe(expected);
    }
  });

  it('reports a result that fits the eight columns it draws', () => {
    // The grid can only show eight bits, so a left shift that forgot to drop the top one would
    // look right on screen and be wrong in the panel underneath it.
    const labelOf: Record<string, string> = {
      AND: 'a & b',
      OR: 'a | b',
      XOR: 'a ^ b',
      'NOT a': '~a',
      'a << 1': 'a << 1',
      'a >> 1': 'a >> 1',
    };
    for (const op of OPS) {
      for (const [a, b] of [
        [180, 92],
        [255, 255],
        [129, 3],
        [1, 254],
      ]) {
        const reported = result(
          lastOf(bitOperations.run({ a: a ?? 0, b: b ?? 0, op })).auxiliary.result?.state,
        );
        const shown = String(reported[labelOf[op] ?? '']).split(' ')[0];
        const expected =
          op === 'AND'
            ? (a ?? 0) & (b ?? 0)
            : op === 'OR'
              ? (a ?? 0) | (b ?? 0)
              : op === 'XOR'
                ? (a ?? 0) ^ (b ?? 0)
                : op === 'NOT a'
                  ? 255 - (a ?? 0)
                  : op === 'a << 1'
                    ? ((a ?? 0) * 2) % 256
                    : Math.floor((a ?? 0) / 2);
        expect(shown, `${op} on ${String(a)}, ${String(b)}`).toBe(String(expected));
        expect(Number(shown)).toBeLessThanOrEqual(255);
      }
    }
  });

  it('draws a shift as bits moving one column, in the direction the operator names', () => {
    // Only the arrows carry this: the result row reads back the same whichever way they point.
    for (const [op, delta] of [
      ['a << 1', 1],
      ['a >> 1', -1],
    ] as const) {
      const trace = bitOperations.run({ a: 180, b: 92, op });
      const arrows = trace.events.filter((ev) => ev.type === 'dependency');
      expect(arrows.length, op).toBe(WIDTH - 1);
      for (const arrow of arrows) {
        if (arrow.type !== 'dependency') continue;
        const [, targetCol] = arrow.target;
        expect(arrow.sources).toHaveLength(1);
        expect(arrow.sources[0]?.[0], `${op} reads a row other than a`).toBe(0);
        expect(arrow.sources[0]?.[1], `${op} at column ${String(targetCol)}`).toBe(
          targetCol + delta,
        );
      }
    }
  });

  it('claims a bit fell off the end only when one did', () => {
    // A shift is exact whenever the edge column holds a 0, and the closing line describes the very
    // row on screen — saying 14 doubled cannot reach 28 would be plainly wrong.
    for (let a = 0; a <= 255; a++) {
      for (const op of ['a << 1', 'a >> 1'] as const) {
        const messages = bitOperations
          .run({ a, b: 92, op })
          .events.flatMap((ev) => (ev.message === undefined ? [] : [ev.message]));
        const closing = messages[messages.length - 1] ?? '';
        const exact = op === 'a << 1' ? a * 2 <= 255 : a % 2 === 0;
        expect(closing.includes('has gone'), `${op} on ${String(a)}`).toBe(!exact);
        expect(
          closing.includes('nothing fell off') || closing.includes('nothing was discarded'),
          `${op} on ${String(a)}`,
        ).toBe(exact);
      }
    }
  });

  it('generates operands that differ, so the three binary operators do not agree', () => {
    // Two numbers agreeing everywhere make AND, OR and XOR look alike, and the page teaches
    // nothing. The generator promises a real disagreement; this is that promise.
    for (const seed of SEEDS) {
      const { a, b } = bitOperations.generateInput(seed);
      expect((a & b) !== (a | b), `seed ${String(seed)}`).toBe(true);
      expect(a ^ b).toBeGreaterThan(0);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = bitOperations.generateInput(seed);
      const a = bitOperations.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(bitOperations.run(input).events));
      expectValidLineReferences(bitOperations, a);
    }
  });
});

describe('Set, clear, toggle and check a bit', () => {
  it('changes the named bit and nothing else', () => {
    for (const seed of SEEDS) {
      const input = bitMaskOps.generateInput(seed);
      const cells = lastOf(bitMaskOps.run(input)).cells;
      const out = readRow(cells[cells.length - 1]);
      const expected =
        input.action === 'set'
          ? input.n | (1 << input.position)
          : input.action === 'clear'
            ? input.n & ~(1 << input.position)
            : input.action === 'toggle'
              ? input.n ^ (1 << input.position)
              : input.n & (1 << input.position);
      expect(out, `seed ${String(seed)} ${input.action}`).toBe(expected);
      if (input.action !== 'check') {
        // Every other column must survive: an operator that forgot the mask would also pass a
        // test that only looked at the target column.
        const changed = (input.n ^ out)
          .toString(2)
          .split('')
          .filter((d) => d === '1').length;
        expect(changed, `seed ${String(seed)} touched too much`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('reports the same number underneath the grid as it draws in it', () => {
    const labelOf: Record<string, string> = {
      set: 'n | mask',
      clear: 'n & ~mask',
      toggle: 'n ^ mask',
      check: 'n & mask',
    };
    for (const action of ['set', 'clear', 'toggle', 'check']) {
      for (const position of [0, 4, 7]) {
        for (const n of [0, 17, 180, 255]) {
          const trace = bitMaskOps.run({ n, position, action });
          const cells = lastOf(trace).cells;
          const reported = result(lastOf(trace).auxiliary.result?.state);
          const expected =
            action === 'set'
              ? n | (1 << position)
              : action === 'clear'
                ? n & ~(1 << position)
                : action === 'toggle'
                  ? n ^ (1 << position)
                  : n & (1 << position);
          expect(
            String(reported[labelOf[action] ?? '']).split(' ')[0],
            `${action} bit ${String(position)} of ${String(n)}`,
          ).toBe(String(expected));
          expect(readRow(cells[cells.length - 1])).toBe(expected);
        }
      }
    }
  });

  it('draws the mask as a single 1 in the named column', () => {
    for (const seed of SEEDS) {
      const input = bitMaskOps.generateInput(seed);
      expect(readRow(lastOf(bitMaskOps.run(input)).cells[1]), `seed ${String(seed)}`).toBe(
        2 ** input.position,
      );
    }
  });

  it('inverts the mask for a clear, so the AND leaves the other columns alone', () => {
    const trace = bitMaskOps.run({ n: 180, position: 5, action: 'clear' });
    const cells = lastOf(trace).cells;
    expect(cells).toHaveLength(4);
    expect(readRow(cells[2])).toBe(255 - 32);
    expect(readRow(cells[3])).toBe(180 & ~32);
  });

  it('reports a check by the value left, not by comparing with the mask', () => {
    for (const position of [0, 3, 7]) {
      for (const n of [0, 1, 128, 180, 255]) {
        const reported = result(
          lastOf(bitMaskOps.run({ n, position, action: 'check' })).auxiliary.result?.state,
        );
        expect(String(reported['n & mask']).startsWith(String(n & (1 << position)))).toBe(true);
      }
    }
  });

  it('never says a column was copied down while it draws a different bit there', () => {
    // `check` is the trap. Its mask holds 0 in every column but the target, and AND's neutral
    // element is 1, not 0, so those columns are wiped rather than carried through. A sentence
    // promising the bit was copied straight down, emitted on the step that draws a 0 over it,
    // teaches the operator backwards.
    for (const action of ACTIONS) {
      for (const position of [0, 3, 7]) {
        for (const n of [0, 180, 255]) {
          const where = `${action} bit ${String(position)} of ${String(n)}`;
          const trace = bitMaskOps.run({ n, position, action });
          const outRow = action === 'clear' ? 3 : 2;
          const target = WIDTH - 1 - position;
          let narration = '';
          let drawn = 0;
          for (const event of trace.events) {
            if (typeof event.message === 'string') narration = event.message;
            if (event.type !== 'setCell' || event.row !== outRow) continue;
            drawn++;
            const nBit = (n >> (WIDTH - 1 - event.col)) & 1;
            if (narration.includes('copied straight down')) {
              expect(Number(event.value), `${where}: claimed a copy, drew something else`).toBe(
                nBit,
              );
            }
            if (action === 'check' && event.col !== target) {
              expect(narration, `${where} column ${String(event.col)}`).toMatch(/discarded|wiped/);
            }
          }
          expect(drawn, `${where}: the result row was never filled in`).toBe(WIDTH);
        }
      }
    }
  });

  it('opens a check by saying the other columns go, not that they survive', () => {
    const opening = bitMaskOps.run({ n: 180, position: 3, action: 'check' }).events[0]?.message;
    expect(opening).not.toMatch(/leaves? the other seven exactly as they were/);
    expect(opening).toMatch(/throws the other seven away/);
  });

  it('picks a position whose bit actually moves for set and clear', () => {
    // Setting a bit already set changes nothing, and the page would show a no-op.
    for (const seed of SEEDS) {
      const { n, position, action } = bitMaskOps.generateInput(seed);
      const bit = (n >> position) & 1;
      if (action === 'set') expect(bit, `seed ${String(seed)}`).toBe(0);
      if (action === 'clear') expect(bit, `seed ${String(seed)}`).toBe(1);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = bitMaskOps.generateInput(seed);
      const a = bitMaskOps.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(bitMaskOps.run(input).events));
      expectValidLineReferences(bitMaskOps, a);
    }
  });
});

describe("Count set bits (Brian Kernighan's method)", () => {
  /** The reference counts by scanning every column, which is the method the page avoids. */
  const scan = (n: number): number => {
    let count = 0;
    for (let i = 0; i < WIDTH; i++) count += (n >> i) & 1;
    return count;
  };

  it('counts the 1s, checked against a column-by-column scan', () => {
    for (let n = 1; n <= 255; n++) {
      const reported = result(lastOf(countSetBits.run({ n })).auxiliary.progress?.state);
      expect(Number(reported['bits set']), `n = ${String(n)}`).toBe(scan(n));
    }
  });

  it('takes one round per 1, not one per column', () => {
    // This is the whole claim of the method: a wrong loop that inspected every column would
    // still report the right count, so the count alone cannot catch it.
    for (let n = 1; n <= 255; n++) {
      const reported = result(lastOf(countSetBits.run({ n })).auxiliary.progress?.state);
      expect(Number(reported.rounds), `n = ${String(n)}`).toBe(scan(n));
    }
  });

  it('empties the drawn number, one column at a time', () => {
    for (const seed of SEEDS) {
      const input = countSetBits.generateInput(seed);
      const trace = countSetBits.run(input);
      expect(readRow(lastOf(trace).cells[0]), `seed ${String(seed)}`).toBe(0);
      // Every intermediate value of n must be the previous one with exactly one 1 removed.
      const drawn = trace.snapshots.map((s) => readRow(s.cells[0]));
      let previous = input.n;
      for (const value of drawn) {
        if (value === previous) continue;
        expect(value, `seed ${String(seed)} skipped a bit`).toBe(previous & (previous - 1));
        previous = value;
      }
    }
  });

  it('generates numbers with several bits set, so the loop has rounds to show', () => {
    for (const seed of SEEDS) {
      const { n } = countSetBits.generateInput(seed);
      expect(scan(n), `seed ${String(seed)}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = countSetBits.generateInput(seed);
      const a = countSetBits.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(countSetBits.run(input).events));
      expectValidLineReferences(countSetBits, a);
    }
  });
});

describe('Bit tricks', () => {
  it('calls a number a power of two exactly when it is one', () => {
    const powers = new Set([1, 2, 4, 8, 16, 32, 64, 128]);
    for (let n = 1; n <= 255; n++) {
      const reported = result(
        lastOf(bitTricks.run({ trick: 'power of two', values: [n] })).auxiliary.result?.state,
      );
      expect(String(reported['power of two']), `n = ${String(n)}`).toBe(
        powers.has(n) ? 'yes' : 'no',
      );
      expect(Number(reported['ones in n'])).toBe(
        n
          .toString(2)
          .split('')
          .filter((d) => d === '1').length,
      );
    }
  });

  it('finds the value that appears an odd number of times', () => {
    for (const seed of SEEDS) {
      const values = [4, 1, 2, 1, 2, seed, seed].map((v) => (v % 60) + 1);
      const reported = result(
        lastOf(bitTricks.run({ trick: 'single number', values })).auxiliary.result?.state,
      );
      const counts = new Map<number, number>();
      for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
      const odd = [...counts.entries()].filter(([, c]) => c % 2 === 1).map(([v]) => v);
      expect(String(reported['appearing an odd number of times']), `seed ${String(seed)}`).toBe(
        odd.length === 0 ? 'none' : odd.join(' '),
      );
      expect(String(reported['xor of all']).split(' ')[0]).toBe(
        String(values.reduce((acc, v) => acc ^ v, 0)),
      );
    }
  });

  it('cancels pairs wherever they sit, not only when they are adjacent', () => {
    // The generator shuffles, and the claim is that order does not matter at all.
    const reported = (values: number[]) =>
      String(
        result(lastOf(bitTricks.run({ trick: 'single number', values })).auxiliary.result?.state)[
          'xor of all'
        ],
      );
    expect(reported([7, 7, 9, 3, 3])).toBe(reported([3, 7, 9, 3, 7]));
    expect(reported([7, 7, 9, 3, 3]).split(' ')[0]).toBe('9');
  });

  it('leaves every folded value marked, not only the last one', () => {
    // Highlights replace per style, so a page that marks the current row without re-sending the
    // earlier ones ends up claiming four of the five values were skipped.
    const values = [7, 12, 3, 12, 7];
    const snapshot = lastOf(bitTricks.run({ trick: 'single number', values }));
    const visited = snapshot.highlights.find((h) => h.style === 'visited');
    const rows = new Set((visited?.cells ?? []).map(([r]) => r));
    expect([...rows].sort((a, b) => a - b)).toEqual(values.map((_, i) => i));
  });

  it('marks the 1s that survive as the reason a number is not a power of two', () => {
    const surviving = (n: number) =>
      (
        lastOf(bitTricks.run({ trick: 'power of two', values: [n] })).highlights.find(
          (h) => h.style === 'error',
        )?.cells ?? []
      ).length;
    // 11 is 00001011: clearing the lowest 1 leaves 00001010, so two columns are the evidence.
    expect(surviving(11)).toBe(2);
    expect(surviving(32)).toBe(0);
  });

  it('swaps the two values and leaves them drawn', () => {
    for (const seed of SEEDS) {
      const a = (seed * 7) % 200 || 5;
      const b = (seed * 13) % 200 || 9;
      const cells = lastOf(bitTricks.run({ trick: 'swap', values: [a, b] })).cells;
      expect(readRow(cells[0]), `seed ${String(seed)}`).toBe(b);
      expect(readRow(cells[1]), `seed ${String(seed)}`).toBe(a);
    }
  });

  it('generates a single-number list with exactly one loner, in a shuffled order', () => {
    for (const seed of SEEDS) {
      const input = bitTricks.generateInput(seed);
      if (input.trick !== 'single number') continue;
      const counts = new Map<number, number>();
      for (const v of input.values) counts.set(v, (counts.get(v) ?? 0) + 1);
      expect(
        [...counts.values()].filter((c) => c % 2 === 1),
        `seed ${String(seed)}`,
      ).toHaveLength(1);
    }
  });

  it('generates both answers to the power-of-two question across the seeds', () => {
    const answers = new Set<string>();
    for (const seed of SEEDS) {
      const input = bitTricks.generateInput(seed);
      if (input.trick !== 'power of two') continue;
      const n = input.values[0] ?? 0;
      answers.add((n & (n - 1)) === 0 ? 'yes' : 'no');
    }
    expect(answers.size).toBe(2);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const input = bitTricks.generateInput(seed);
      const a = bitTricks.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(bitTricks.run(input).events));
      expectValidLineReferences(bitTricks, a);
    }
  });
});

describe('every selector on every bits page', () => {
  /**
   * The catalogue-wide narration check only runs the inputs the generators happen to produce, so
   * on a page with a drop-down most of the branches never reach it. These are the nouns that check
   * looks for; "the 1 moves" and "its 1 passes through" both collided with them here.
   */
  const singularPlural =
    /\b1 (buckets|cells|characters|comparisons|copies|digits|duplicates|edges|elements|items|levels|moves|nodes|passes|probes|reads|rounds|rows|shifts|steps|swaps|switches|values|ways|writes)\b/;

  const narrations = (trace: Trace<'grid'>): string[] =>
    trace.events.flatMap((ev) => (ev.message === undefined ? [] : [ev.message]));

  it('narrates without misreading a count of one as a plural', () => {
    const traces: [string, Trace<'grid'>][] = [
      ...OPS.map((op): [string, Trace<'grid'>] => [op, bitOperations.run({ a: 180, b: 92, op })]),
      ...ACTIONS.flatMap((action) =>
        [0, 1, 5, 7].map((position): [string, Trace<'grid'>] => [
          `${action} ${String(position)}`,
          bitMaskOps.run({ n: 180, position, action }),
        ]),
      ),
      ...TRICKS.map((trick): [string, Trace<'grid'>] => [
        trick,
        bitTricks.run({ trick, values: [8, 3, 3] }),
      ]),
      ['count', countSetBits.run({ n: 1 })],
      ['count', countSetBits.run({ n: 255 })],
      ...['counting', 'Gray code'].map((order): [string, Trace<'grid'>] => [
        order,
        bitmaskSubsets.run({ values: [3, 5, 9, 17], order }),
      ]),
      ...['counting', 'Gray code'].map((order): [string, Trace<'grid'>] => [
        `${order} pair`,
        bitmaskSubsets.run({ values: [3, 5], order }),
      ]),
      ...SET_OPS.map((op): [string, Trace<'grid'>] => [
        op,
        bitsetOperations.run({ a: [0, 2, 4], b: [2, 3, 4], op }),
      ]),
    ];
    for (const [label, trace] of traces)
      for (const message of narrations(trace))
        expect(singularPlural.test(message), `${label}: ${message}`).toBe(false);
  });

  it('points every step at a real source line, on every branch', () => {
    for (const op of OPS)
      expectValidLineReferences(bitOperations, bitOperations.run({ a: 180, b: 92, op }));
    for (const action of ACTIONS)
      for (const position of [0, 1, 7])
        expectValidLineReferences(bitMaskOps, bitMaskOps.run({ n: 180, position, action }));
    for (const trick of TRICKS)
      expectValidLineReferences(bitTricks, bitTricks.run({ trick, values: [8, 3, 3] }));
    for (const n of [1, 128, 255]) expectValidLineReferences(countSetBits, countSetBits.run({ n }));
    for (const order of ['counting', 'Gray code'])
      for (const values of [
        [3, 5],
        [3, 5, 9, 17],
      ])
        expectValidLineReferences(bitmaskSubsets, bitmaskSubsets.run({ values, order }));
    for (const op of SET_OPS)
      expectValidLineReferences(
        bitsetOperations,
        bitsetOperations.run({ a: [0, 2, 4], b: [2, 3, 4], op }),
      );
  });
});

describe('Subset enumeration and Gray code', () => {
  /** The powerset built by recursion, which knows nothing about masks or bit order. */
  const powerset = (items: readonly number[]): number[][] =>
    items.length === 0
      ? [[]]
      : powerset(items.slice(1)).flatMap((rest) => [rest, [items[0] ?? 0, ...rest]]);

  const rowsOf = (trace: Trace<'grid'>): number[][] =>
    lastOf(trace).cells.map((row) => row.map((cell) => Number(cell ?? 0)));

  /** The subset a drawn row names: column c is bit n-1-c, so the items run right to left. */
  const subsetOf = (row: readonly number[], items: readonly number[]): number[] =>
    items.filter((_, j) => row[items.length - 1 - j] === 1);

  const flipsBetweenRows = (rows: readonly number[][]): number[] =>
    rows.slice(1).map((row, i) => row.filter((bit, c) => bit !== (rows[i]?.[c] ?? 0)).length);

  it('lists every subset exactly once, in both orders', () => {
    for (const order of ['counting', 'Gray code']) {
      for (const seed of SEEDS) {
        const input = bitmaskSubsets.generateInput(seed);
        const items = input.values;
        const rows = rowsOf(bitmaskSubsets.run({ values: items, order }));
        const drawn = rows.map((row) => subsetOf(row, items).join(','));
        const expected = powerset(items).map((sub) =>
          items.filter((v) => sub.includes(v)).join(','),
        );
        expect(new Set(drawn).size, `${order} seed ${String(seed)}`).toBe(rows.length);
        expect([...drawn].sort()).toEqual([...expected].sort());
      }
    }
  });

  it('changes one item per step in Gray order and more in counting order', () => {
    // This is the only reason Gray code exists, and it lives in the drawing rather than in a
    // count: an order that listed the same subsets differently would pass the test above.
    for (const seed of SEEDS) {
      const items = bitmaskSubsets.generateInput(seed).values;
      const n = items.length;
      const gray = flipsBetweenRows(
        rowsOf(bitmaskSubsets.run({ values: items, order: 'Gray code' })),
      );
      expect(
        gray.every((f) => f === 1),
        `seed ${String(seed)}`,
      ).toBe(true);
      expect(gray.reduce((x, y) => x + y, 0)).toBe(2 ** n - 1);

      const counting = flipsBetweenRows(
        rowsOf(bitmaskSubsets.run({ values: items, order: 'counting' })),
      );
      // Adding 1 flips the lowest 0 and every 1 below it, which sums to 2^(n+1) − n − 2.
      expect(counting.reduce((x, y) => x + y, 0)).toBe(2 ** (n + 1) - n - 2);
      expect(counting.some((f) => f > 1)).toBe(true);
    }
  });

  it('labels each row with the mask its cells actually spell', () => {
    // The label reads high bit first, so column c must hold bit n-1-c. Reversing that inside the
    // page leaves every subset still listed once and every Gray step still a single flip — the
    // only thing that breaks is the agreement between the label and the row beside it.
    for (const order of ['counting', 'Gray code']) {
      for (const seed of SEEDS.slice(0, 6)) {
        const items = bitmaskSubsets.generateInput(seed).values;
        const snapshot = lastOf(bitmaskSubsets.run({ values: items, order }));
        const labels = snapshot.rowLabels ?? [];
        snapshot.cells.forEach((row, i) => {
          expect(row.map((cell) => String(cell ?? '')).join(''), `${order} row ${String(i)}`).toBe(
            labels[i],
          );
        });
      }
    }
  });

  it('reports the same number of single-item changes as it draws', () => {
    for (const order of ['counting', 'Gray code']) {
      for (const seed of SEEDS.slice(0, 6)) {
        const items = bitmaskSubsets.generateInput(seed).values;
        const trace = bitmaskSubsets.run({ values: items, order });
        const drawn = flipsBetweenRows(rowsOf(trace)).reduce((x, y) => x + y, 0);
        const reported = result(lastOf(trace).auxiliary.walk?.state);
        expect(Number(reported['single-item changes']), `${order} seed ${String(seed)}`).toBe(
          drawn,
        );
      }
    }
  });

  it('generates items whose subsets all have different sums', () => {
    // A repeated total would make two different subsets look like the same one on the panel.
    for (const seed of SEEDS) {
      const { values } = bitmaskSubsets.generateInput(seed);
      const sums = powerset(values).map((sub) => sub.reduce((a, b) => a + b, 0));
      expect(new Set(sums).size, `seed ${String(seed)}`).toBe(sums.length);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const order of ['counting', 'Gray code'])
      for (const seed of [1, 2, 3]) {
        const input = { values: bitmaskSubsets.generateInput(seed).values, order };
        const a = bitmaskSubsets.run(input);
        expect(JSON.stringify(a.events)).toBe(JSON.stringify(bitmaskSubsets.run(input).events));
        expectValidLineReferences(bitmaskSubsets, a);
      }
  });
});

describe('Bitset operations', () => {
  const membersOf = (row: readonly (number | string | null)[] | undefined): number[] =>
    Array.from({ length: UNIVERSE }, (_, i) => i).filter((i) => Number(row?.[i] ?? 0) === 1);

  it('computes the set the operation names, checked against plain sets', () => {
    for (const op of SET_OPS) {
      for (const seed of SEEDS) {
        const input = bitsetOperations.generateInput(seed);
        const cells = lastOf(bitsetOperations.run({ ...input, op })).cells;
        const setA = new Set(input.a);
        const setB = new Set(input.b);
        const universe = Array.from({ length: UNIVERSE }, (_, i) => i);
        const expected = universe.filter((i) =>
          op === 'union'
            ? setA.has(i) || setB.has(i)
            : op === 'intersection'
              ? setA.has(i) && setB.has(i)
              : op === 'difference'
                ? setA.has(i) && !setB.has(i)
                : setA.has(i) !== setB.has(i),
        );
        expect(membersOf(cells[cells.length - 1]), `${op} seed ${String(seed)}`).toEqual(expected);
        expect(membersOf(cells[0])).toEqual([...setA].sort((x, y) => x - y));
        expect(membersOf(cells[1])).toEqual([...setB].sort((x, y) => x - y));
      }
    }
  });

  it('draws the inverted set for a difference, which is what makes the AND work', () => {
    const trace = bitsetOperations.run({ a: [0, 2, 4], b: [2, 3, 4], op: 'difference' });
    const cells = lastOf(trace).cells;
    expect(cells).toHaveLength(4);
    expect(membersOf(cells[2])).toEqual([0, 1, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(membersOf(cells[3])).toEqual([0]);
  });

  it('reports the size of the result it drew', () => {
    for (const op of SET_OPS) {
      const input = bitsetOperations.generateInput(3);
      const trace = bitsetOperations.run({ ...input, op });
      const cells = lastOf(trace).cells;
      const reported = result(lastOf(trace).auxiliary.sets?.state);
      expect(Number(reported['elements in the result']), op).toBe(
        membersOf(cells[cells.length - 1]).length,
      );
    }
  });

  it('generates two sets that overlap without either containing the other', () => {
    // Nested or disjoint sets make union and symmetric difference agree, and then the selector
    // has nothing to show.
    for (const seed of SEEDS) {
      const { a, b } = bitsetOperations.generateInput(seed);
      const answers = SET_OPS.map((op) =>
        membersOf(lastOf(bitsetOperations.run({ a, b, op })).cells.at(-1)).join(','),
      );
      expect(new Set(answers).size, `seed ${String(seed)}`).toBe(SET_OPS.length);
    }
  });

  const columnsOf = (): number[] => Array.from({ length: UNIVERSE }, (_, i) => i);

  /**
   * The four answers column by column, each read off the row the page drew for that operation:
   * one run per selector, so these are the page's own output and not a second opinion about it.
   * `overlap` is the set the closing sentence claims — kept by union and by intersection, dropped
   * by both differences — and `disagree` is the set it used to claim.
   */
  const columnSets = (a: number[], b: number[]): { overlap: number[]; disagree: number[] } => {
    const drawn = new Map<string, Set<number>>(
      SET_OPS.map((op) => [
        op,
        new Set(membersOf(lastOf(bitsetOperations.run({ a, b, op })).cells.at(-1))),
      ]),
    );
    const keeps = (op: string, i: number): boolean => drawn.get(op)?.has(i) === true;
    return {
      overlap: columnsOf().filter(
        (i) =>
          keeps('union', i) &&
          keeps('intersection', i) &&
          !keeps('difference', i) &&
          !keeps('symmetric difference', i),
      ),
      disagree: columnsOf().filter((i) => new Set(SET_OPS.map((op) => keeps(op, i))).size > 1),
    };
  };

  const closingNarration = (trace: Trace<'grid'>): string =>
    trace.events.flatMap((ev) => (ev.message === undefined ? [] : [ev.message])).at(-1) ?? '';

  /** `{3, 4, 12}`, or `{}` when nothing is in it: the listing the page writes a set with. */
  const listing = (members: readonly number[]): string =>
    members.length === 0 ? '{}' : `{${members.join(', ')}}`;

  const OVERLAP_CASES: [string, number[], number[]][] = [
    ...[1, 4, 9].map((seed): [string, number[], number[]] => {
      const { a, b } = bitsetOperations.generateInput(seed);
      return [`seed ${String(seed)}`, a, b];
    }),
    // The generator insists on two shared elements, so no seed is disjoint — and disjoint is the
    // case that separates the two readings hardest: nothing is shared while three of the four
    // answers still differ.
    ['disjoint', [0], [1]],
  ];

  it('closes on the overlap as what both keeping operations share', () => {
    // The sentence is checked against the set the four drawn rows pick out by the definition, so
    // no element list is copied off the page.
    for (const [label, a, b] of OVERLAP_CASES) {
      const { overlap } = columnSets(a, b);
      for (const op of SET_OPS)
        expect(closingNarration(bitsetOperations.run({ a, b, op })), `${label} ${op}`).toContain(
          `the sets overlap, ${listing(overlap)} — the columns both union and intersection keep, ` +
            'and both differences drop.',
        );
    }
  });

  it('does not offer that overlap as the columns the four operations disagree about', () => {
    // Each column is decided by (in A, in B), and (0, 0) is the only pair all four agree on: the
    // four therefore disagree across the whole of A | B, and the overlap is one disagreeing case
    // out of three rather than the disagreement set itself.
    for (const [label, a, b] of OVERLAP_CASES) {
      const { overlap, disagree } = columnSets(a, b);
      expect(disagree, label).toEqual(columnsOf().filter((i) => a.includes(i) || b.includes(i)));
      expect(disagree, label).not.toEqual(overlap);
      for (const op of SET_OPS)
        expect(closingNarration(bitsetOperations.run({ a, b, op })), `${label} ${op}`).not.toMatch(
          /disagree/,
        );
    }
  });

  it('marks that overlap, and nothing else, in the top two rows', () => {
    for (const [label, a, b] of OVERLAP_CASES) {
      const { overlap } = columnSets(a, b);
      for (const op of SET_OPS) {
        const marked = lastOf(bitsetOperations.run({ a, b, op })).highlights.find(
          (h) => h.style === 'compare',
        );
        expect(marked?.cells ?? [], `${label} ${op}`).toEqual(
          overlap.flatMap((i): CellRef[] => [
            [0, i],
            [1, i],
          ]),
        );
      }
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const op of SET_OPS)
      for (const seed of [1, 2]) {
        const input = { ...bitsetOperations.generateInput(seed), op };
        const a = bitsetOperations.run(input);
        expect(JSON.stringify(a.events)).toBe(JSON.stringify(bitsetOperations.run(input).events));
        expectValidLineReferences(bitsetOperations, a);
      }
  });
});
