import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { countIslands } from '@/algorithms/grids/countIslands';
import { FILL_COLOR, floodFill } from '@/algorithms/grids/floodFill';
import { landGrid, regionGrid, type GridInput } from '@/algorithms/grids/input';
import type { CellRef, CellValue, GridSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'grid'>): GridSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

function refFill(grid: CellValue[][], color: number): CellValue[][] {
  const out = grid.map((r) => r.slice());
  const old = out[0]?.[0];
  if (old === color) return out;
  const stack: [number, number][] = [[0, 0]];
  while (stack.length) {
    const [i, j] = stack.pop() ?? [0, 0];
    if (i < 0 || j < 0 || i >= out.length || j >= (out[0]?.length ?? 0)) continue;
    if (out[i]?.[j] !== old) continue;
    const row = out[i];
    if (row) row[j] = color;
    stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return out;
}

function refIslands(grid: CellValue[][]): number {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const seen = new Set<string>();
  let count = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (grid[r]?.[c] === 0 || seen.has(`${r},${c}`)) continue;
      count++;
      const st: [number, number][] = [[r, c]];
      seen.add(`${r},${c}`);
      while (st.length) {
        const [i, j] = st.pop() ?? [0, 0];
        for (const [di, dj] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const ni = i + (di ?? 0);
          const nj = j + (dj ?? 0);
          if (
            ni < 0 ||
            nj < 0 ||
            ni >= rows ||
            nj >= cols ||
            grid[ni]?.[nj] === 0 ||
            seen.has(`${ni},${nj}`)
          )
            continue;
          seen.add(`${ni},${nj}`);
          st.push([ni, nj]);
        }
      }
    }
  return count;
}

const inputArb: fc.Arbitrary<GridInput> = fc.record({
  rows: fc.integer({ min: 2, max: 8 }),
  cols: fc.integer({ min: 2, max: 9 }),
  seed: fc.integer({ min: 1, max: 9999 }),
});

describe('grid inputs', () => {
  it('derive grids of the requested size deterministically', () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const g = regionGrid(input);
        expect(g).toHaveLength(input.rows);
        expect(g.every((r) => r.length === input.cols)).toBe(true);
        expect(regionGrid(input)).toEqual(g);
        expect(
          landGrid(input)
            .flat()
            .every((v) => v === 0 || v === 1),
        ).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});

describe('Flood fill', () => {
  it('fills exactly the connected region of the start value, seeded and property-based', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = floodFill.generateInput(seed);
      expect(last(floodFill.run(input)).cells).toEqual(refFill(regionGrid(input), FILL_COLOR));
    }
    fc.assert(
      fc.property(inputArb, (input) => {
        const trace = floodFill.run(input);
        const grid = regionGrid(input);
        expect(last(trace).cells).toEqual(refFill(grid, FILL_COLOR));
        const old = grid[0]?.[0];
        for (const s of trace.snapshots) {
          s.cells.forEach((row, r) => {
            row.forEach((v, c) => {
              if (v === FILL_COLOR) expect(grid[r]?.[c]).toBe(old);
            });
          });
        }
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(floodFill, floodFill.run(floodFill.generateInput(3)));
  });
});

describe('Flood fill highlights', () => {
  it('never greys out a filled cell and ends on the loop condition', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 300 }), (seed) => {
        const trace = floodFill.run(floodFill.generateInput(seed));
        for (const s of trace.snapshots) {
          const key = (c: CellRef) => `${c[0]},${c[1]}`;
          const path = new Set(
            s.highlights.filter((h) => h.style === 'path').flatMap((h) => h.cells.map(key)),
          );
          const muted = s.highlights
            .filter((h) => h.style === 'muted')
            .flatMap((h) => h.cells.map(key));
          expect(muted.filter((c) => path.has(c))).toEqual([]);
        }
        expect(trace.events[trace.events.length - 1]?.line).toBe(5);
      }),
      { numRuns: 100 },
    );
  });
});

describe('Count islands', () => {
  it('matches the reference count and colours every land cell, seeded and property-based', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = countIslands.generateInput(seed);
      expect(
        (last(countIslands.run(input)).auxiliary.islands?.state as { count: number }).count,
      ).toBe(refIslands(landGrid(input)));
    }
    fc.assert(
      fc.property(inputArb, (input) => {
        const s = last(countIslands.run(input));
        const grid = landGrid(input);
        expect((s.auxiliary.islands?.state as { count: number }).count).toBe(refIslands(grid));
        const land = grid.flat().filter((v) => v === 1).length;
        const coloured = new Set(s.highlights.flatMap((h) => h.cells.map(([r, c]) => `${r},${c}`)));
        expect(coloured.size).toBe(land);
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(countIslands, countIslands.run(countIslands.generateInput(4)));
    expectValidLineReferences(countIslands, countIslands.run({ rows: 2, cols: 2, seed: 1 }));
  });
});

describe('registry', () => {
  it('lists the grid algorithms under graphs', () => {
    const ids =
      registry
        .byCategory()
        .find((g) => g.category === 'graph')
        ?.algorithms.map((a) => a.id) ?? [];
    expect(ids).toContain('flood-fill');
    expect(ids).toContain('count-islands');
  });
});
