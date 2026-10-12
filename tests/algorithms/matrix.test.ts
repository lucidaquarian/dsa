import { describe, expect, it } from 'vitest';
import { generateSquareInput, rect, sideOf, sortedRect, square } from '@/algorithms/matrix/input';
import { matrixRotate } from '@/algorithms/matrix/rotate';
import { matrixSearch } from '@/algorithms/matrix/searchSorted';
import { matrixSpiral } from '@/algorithms/matrix/spiral';
import { matrixTranspose } from '@/algorithms/matrix/transpose';
import type { AlgorithmMeta } from '@/engine/registry';
import type { CellValue, GridSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'grid'>): GridSnapshot => trace.snapshots.at(-1) ?? trace.initial;
const grid = (trace: Trace<'grid'>): CellValue[][] => last(trace).cells;

const panel = (trace: Trace<'grid'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

/** Built in a second matrix, which is what doing it in place avoids. */
const refTranspose = (m: number[][]): number[][] => m.map((_, r) => m.map((row) => row[r] ?? 0));

const refRotate = (m: number[][]): number[][] =>
  m.map((_, r) => m.map((row) => row[r] ?? 0).reverse());

describe('Matrix transpose', () => {
  it('agrees with building the reflection in a second matrix, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = matrixTranspose.generateInput(seed);
      expect(grid(matrixTranspose.run(input)), `seed ${seed}`).toEqual(
        refTranspose(square(input.values)),
      );
    }
  });

  it('is its own inverse: transposing twice gives the matrix back', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const input = generateSquareInput(seed);
      const once = grid(matrixTranspose.run(input)) as number[][];
      const twice = grid(matrixTranspose.run({ values: once.flat() }));
      expect(twice, `seed ${seed}`).toEqual(square(input.values));
    }
  });

  /**
   * Walking the whole matrix instead of just the half above the diagonal swaps every pair
   * twice and puts it back as it started, which would look identical for a symmetric matrix
   * and wrong for every other one. The swap count is what pins the loop bounds.
   */
  it('swaps once per pair above the diagonal, and never touches the diagonal', () => {
    for (const side of [2, 3, 4, 5]) {
      const input = generateSquareInput(1, side);
      const cost = panel(matrixTranspose.run(input), 'cost');
      expect(cost.swaps, `side ${String(side)}`).toBe((side * (side - 1)) / 2);
    }
  });
});

describe('Matrix rotation', () => {
  it('agrees with building the quarter turn in a second matrix, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = matrixRotate.generateInput(seed);
      expect(grid(matrixRotate.run(input)), `seed ${seed}`).toEqual(
        refRotate(square(input.values)),
      );
    }
  });

  it('comes back to the start after four turns', () => {
    const input = generateSquareInput(3);
    let values = input.values;
    for (let turn = 0; turn < 4; turn++)
      values = (grid(matrixRotate.run({ values })) as number[][]).flat();
    expect(square(values)).toEqual(square(input.values));
  });

  it('sends the first row to the last column', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(grid(matrixRotate.run({ values }))).toEqual([
      [7, 4, 1],
      [8, 5, 2],
      [9, 6, 3],
    ]);
  });

  /**
   * The reflection pass is a flip, not a rotation, and which half of the turn it already got
   * right is the whole point of the step. Index algebra settles it: the transpose puts m[r][c]
   * at (c, r) and the finished turn puts it at (c, n−1−r), so every cell is already in its
   * final row and almost none in its final column — the row is right, read the wrong way
   * along, which is exactly what reversing each row afterwards repairs. The mirror claim (the
   * right column in the wrong order) is the false one: reversing a row cannot change any
   * cell's row, so it could not repair a vertical order. Both orientations are measured from
   * the snapshots below, and only then is the narration held to whichever measured true.
   */
  it('reflects every column into the right row in the wrong order, and narrates it that way round', () => {
    const cases = [
      ...[1, 4, 9].map((seed) => generateSquareInput(seed)),
      // the clearest case to read by hand: row 0 is 1 2 3 down column 0 of the transpose and
      // 1 2 3 down column 2 of the turn — same order, wrong column
      { values: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    ];

    for (const input of cases) {
      const m = square(input.values);
      const n = m.length;
      const trace = matrixRotate.run(input);
      const firstReversal = trace.events.findIndex((event) => event.line === 8);
      expect(
        firstReversal,
        `side ${String(n)}: the reverse pass should be reached`,
      ).toBeGreaterThan(0);
      // the state the reflection left behind: one step before the first row-reversal swap
      const reflected = (trace.snapshots[firstReversal - 1] ?? trace.initial).cells as number[][];
      const turned = grid(trace) as number[][];

      const where = (cells: number[][], value: number): [number, number] => {
        for (let r = 0; r < n; r++)
          for (let c = 0; c < n; c++) if (cells[r]?.[c] === value) return [r, c];
        throw new Error(`${String(value)} went missing`);
      };
      let finalRow = 0;
      let finalColumn = 0;
      for (const value of m.flat()) {
        const [reflectedRow, reflectedColumn] = where(reflected, value);
        const [turnedRow, turnedColumn] = where(turned, value);
        if (reflectedRow === turnedRow) finalRow++;
        if (reflectedColumn === turnedColumn) finalColumn++;
      }
      expect(finalRow, `side ${String(n)}: every cell already in its final row`).toBe(n * n);
      expect(finalColumn, `side ${String(n)}: and not every one in its final column`).toBeLessThan(
        n * n,
      );
      // right row, wrong way along: the reversal that follows is not a no-op on any row
      for (let r = 0; r < n; r++) {
        expect([...(reflected[r] ?? [])].reverse(), `side ${String(n)}: row ${String(r)}`).toEqual(
          turned[r],
        );
        expect(
          reflected[r],
          `side ${String(n)}: row ${String(r)} is not already in order`,
        ).not.toEqual(turned[r]);
      }

      // Of the two orientations the sentence could assert, the measurement above says which one
      // it is allowed to be, so the words come from the indices rather than from the page.
      const right = finalRow === n * n ? 'row' : 'column';
      const wrong = right === 'row' ? 'column' : 'row';
      const said = trace.events.find((event) => event.line === 3)?.message ?? '';
      expect(said, 'the reflection step should narrate').not.toBe('');
      expect(said, `side ${String(n)}: the ${right} is the one the reflection gets right`).toMatch(
        new RegExp(`every ${wrong} into the right ${right}`),
      );
      expect(said, `side ${String(n)}: and the ${wrong} is not`).not.toMatch(
        new RegExp(`every ${right} into the right ${wrong}`),
      );
      expect(said, `side ${String(n)}: the order it leaves behind is the wrong one`).toMatch(
        /in the wrong order/,
      );
    }
  });
});

describe('Spiral traversal', () => {
  /**
   * Peel the first row off, turn what is left anticlockwise, repeat. The same walk written
   * a completely different way — the turn has to be anticlockwise so the old right column
   * becomes the new top row.
   */
  const refSpiral = (m: number[][]): number[] => {
    const out: number[] = [];
    let rest = m.map((row) => [...row]);
    while (rest.length > 0 && (rest[0]?.length ?? 0) > 0) {
      out.push(...(rest.shift() ?? []));
      rest = rest[0] ? rest[0].map((_, c) => rest.map((row) => row[c] ?? 0)).reverse() : [];
    }
    return out;
  };

  it('reads the same order as peeling a row off and rotating, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = matrixSpiral.generateInput(seed);
      const cells = rect(input.values, input.cols);
      const order = String(panel(matrixSpiral.run(input), 'visited').order)
        .split(' ')
        .map(Number);
      expect(order, `seed ${seed}`).toEqual(refSpiral(cells));
    }
  });

  it('reads every cell exactly once, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = matrixSpiral.generateInput(seed);
      const cells = rect(input.values, input.cols);
      const path = last(matrixSpiral.run(input)).path.map((c) => c.join(','));
      expect(path.length, `seed ${seed}`).toBe(cells.length * (cells[0]?.length ?? 0));
      expect(new Set(path).size, `seed ${seed}: no cell twice`).toBe(path.length);
    }
  });

  /**
   * The two guards inside the loop exist only for matrices one row or one column thick.
   * Without them the single line is read forwards and then straight back again, which no
   * square input would ever reveal.
   */
  it('reads a single row and a single column once, not twice', () => {
    const row = panel(matrixSpiral.run({ values: [1, 2, 3, 4], cols: 4 }), 'visited');
    expect(row.order).toBe('1 2 3 4');
    const column = panel(matrixSpiral.run({ values: [1, 2, 3, 4], cols: 1 }), 'visited');
    expect(column.order).toBe('1 2 3 4');
  });
});

describe('Sorted matrix search', () => {
  it('agrees with looking at every cell, across seeds', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = matrixSearch.generateInput(seed);
      const flat = sortedRect(input.values, input.cols).flat();
      expect(panel(matrixSearch.run(input), 'search').found, `seed ${seed}`).toBe(
        flat.includes(input.target),
      );
    }
  });

  it('reports a cell that really holds the target', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = matrixSearch.generateInput(seed);
      const trace = matrixSearch.run(input);
      const result = panel(trace, 'search');
      if (result.found !== true) continue;
      const [r = 0, c = 0] = String(result.at).split(', ').map(Number);
      expect(grid(trace)[r]?.[c], `seed ${seed}`).toBe(input.target);
    }
  });

  it('meets both outcomes across the seeds it generates', () => {
    const outcomes = new Set<boolean>();
    for (let seed = 1; seed <= 10; seed++) {
      const input = matrixSearch.generateInput(seed);
      outcomes.add(sortedRect(input.values, input.cols).flat().includes(input.target));
    }
    expect(outcomes, 'seeds should produce hits and misses').toEqual(new Set([true, false]));
  });

  /**
   * The staircase is worth having only because it never looks at most of the matrix. A page
   * that scanned every cell would answer identically, so only the step count can tell.
   */
  it('takes at most one step per row plus one per column', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = matrixSearch.generateInput(seed);
      const cells = sortedRect(input.values, input.cols);
      const rows = cells.length;
      const cols = cells[0]?.length ?? 0;
      const steps = Number(panel(matrixSearch.run(input), 'search').steps);
      expect(steps, `seed ${seed}`).toBeLessThanOrEqual(rows + cols);
      expect(steps, `seed ${seed}: and fewer than looking everywhere`).toBeLessThan(rows * cols);
    }
  });
});

describe('the flat list', () => {
  it('folds into the largest whole square that fits', () => {
    expect(sideOf([1, 2, 3, 4, 5])).toBe(2);
    expect(square([1, 2, 3, 4, 5])).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });

  it('drops a trailing part-row rather than padding it', () => {
    expect(rect([1, 2, 3, 4, 5], 2)).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });

  it('sorts into a grid that rises along every row and every column', () => {
    const cells = sortedRect([9, 3, 7, 1, 8, 2, 6, 4], 4);
    for (const row of cells)
      for (let c = 1; c < row.length; c++) expect(row[c] ?? 0).toBeGreaterThan(row[c - 1] ?? 0);
    for (let c = 0; c < 4; c++)
      for (let r = 1; r < cells.length; r++)
        expect(cells[r]?.[c] ?? 0).toBeGreaterThan(cells[r - 1]?.[c] ?? 0);
  });
});

describe.each([
  ['Transpose', matrixTranspose],
  ['Rotate', matrixRotate],
  ['Spiral', matrixSpiral],
  ['Search', matrixSearch],
])('%s', (_name, meta: AlgorithmMeta) => {
  it('is deterministic and references only real source lines', () => {
    const input = meta.generateInput(4);
    expect(meta.run(input)).toEqual(meta.run(input));
    expectValidLineReferences(meta, meta.run(input));
  });

  it('keeps no working highlight past the step that owns it', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const left = (last(meta.run(meta.generateInput(seed)) as Trace<'grid'>).highlights ?? [])
        .filter((h) => h.cells.length > 0)
        .map((h) => h.style);
      expect(left, `seed ${seed}`).not.toContain('compare');
    }
  });
});
