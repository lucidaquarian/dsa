import { describe, expect, it } from 'vitest';
import { bitMaskOps } from '@/algorithms/bits/bitMaskOps';
import { bitOperations } from '@/algorithms/bits/bitOperations';
import { bitTricks } from '@/algorithms/bits/bitTricks';
import { countSetBits } from '@/algorithms/bits/countSetBits';
import { ACTIONS, OPS, TRICKS, WIDTH } from '@/algorithms/bits/input';
import type { Trace } from '@/engine/trace';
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
  });
});
