import { describe, expect, it } from 'vitest';
import { sudokuSolver } from '@/algorithms/backtracking/sudoku';
import { aStar, manhattan } from '@/algorithms/graphs/aStar';
import type { GraphSpec } from '@/engine/reducers/graph';
import type { Trace } from '@/engine/trace';
import { validateInput } from '@/engine/validate';

/**
 * Two searches that announced an answer they had not found.
 *
 * A* says in as many words that its route is optimal "because h never overestimates", and the
 * Sudoku page says a board is solved when no blank is left. Both claims were conditional on
 * something neither page checked: that every node has a position to measure to, and that the
 * squares given to begin with do not already break a rule. Where the condition failed, so did
 * the answer — and the page said it had one anyway.
 */

const panel = (
  trace: { snapshots: readonly { auxiliary: Record<string, { state: unknown } | undefined> }[] },
  name: string,
): Record<string, unknown> => {
  const state = trace.snapshots[trace.snapshots.length - 1]?.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const messages = (trace: { events: readonly { message?: string }[] }): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

describe('A*: a heuristic for a node with no position', () => {
  /**
   * A maze along the top and down the right, with a long way round the bottom, plus one node
   * that is not a grid cell — the shape the graph editor produces, where an added node is named
   * `n0`, `n1`, … and never `r<row>c<col>`. `cellOf` read any such id as cell (0, 0), the
   * opposite corner of this maze, so h(r4c4) came out 8 against a true remaining cost of 1: the
   * target was popped with a worse g than necessary while the cheaper route sat behind an
   * inflated f, and the page called a ten-hop route optimal with a nine-hop one available.
   */
  const maze: GraphSpec = {
    directed: false,
    weighted: false,
    nodes: [
      'r0c0',
      'r0c1',
      'r0c2',
      'r1c2',
      'r1c3',
      'r2c3',
      'r3c3',
      'r4c1',
      'r4c2',
      'r4c3',
      'r4c4',
      'added',
    ].map((id) => ({ id })),
    edges: [
      ['r0c0', 'r0c1'],
      ['r0c1', 'r0c2'],
      ['r0c2', 'r1c2'],
      ['r1c2', 'r1c3'],
      ['r1c3', 'r2c3'],
      ['r2c3', 'r3c3'],
      ['r3c3', 'r4c3'],
      ['r4c1', 'r4c2'],
      ['r4c2', 'r4c3'],
      ['r4c3', 'r4c4'],
      ['r4c1', 'added'],
      ['r4c4', 'added'],
    ].map(([from, to]) => ({ from: String(from), to: String(to) })),
  };

  /** Fewest hops, by breadth-first search: every edge on this page costs 1. */
  const hops = (spec: GraphSpec, from: string, to: string): number => {
    const next = new Map<string, string[]>(spec.nodes.map((n) => [n.id, []]));
    for (const e of spec.edges) {
      next.get(e.from)?.push(e.to);
      next.get(e.to)?.push(e.from);
    }
    const seen = new Map<string, number>([[from, 0]]);
    const queue = [from];
    while (queue.length > 0) {
      const at = queue.shift();
      if (at === undefined) break;
      for (const v of next.get(at) ?? []) {
        if (seen.has(v)) continue;
        seen.set(v, (seen.get(at) ?? 0) + 1);
        queue.push(v);
      }
    }
    return seen.get(to) ?? -1;
  };

  it('finds the shortest route when the target is not a grid cell', () => {
    expect(validateInput(aStar.inputSchema, { graph: maze })).toBeNull();
    const trace = aStar.run({ graph: maze });
    const said = messages(trace).join(' ');
    const shortest = hops(maze, 'r0c0', 'added');
    expect(shortest).toBe(9);
    expect(said).toContain(`costs ${String(shortest)}`);
    expect(said).not.toContain('costs 10');
  });

  it('never overestimates what is left, which is what makes the route optimal', () => {
    // Admissibility, stated directly: h(x) may not exceed the true remaining cost from x.
    for (const node of maze.nodes) {
      const remaining = hops(maze, node.id, 'added');
      expect(manhattan(node.id, 'added'), node.id).toBeLessThanOrEqual(remaining);
    }
    // A node with no position has none to measure, in either direction.
    expect(manhattan('added', 'r0c0')).toBe(0);
    expect(manhattan('r0c0', 'added')).toBe(0);
    expect(manhattan('n7', 'n8')).toBe(0);
    // And between two cells it is still the Manhattan distance.
    expect(manhattan('r0c0', 'r3c4')).toBe(7);
    expect(manhattan('r2c2', 'r2c2')).toBe(0);
  });
});

describe('Sudoku: a board whose givens already break a rule', () => {
  const grid = (trace: Trace<'grid'>): number[][] =>
    (trace.snapshots[trace.snapshots.length - 1] ?? trace.initial).cells.map((row) =>
      row.map((cell) => (typeof cell === 'number' ? cell : 0)),
    );

  /** Every row, column and box holds 1-9 once: the definition, not the page's opinion. */
  const isSolution = (board: number[][]): boolean => {
    const ok = (cells: number[]): boolean =>
      new Set(cells).size === 9 && cells.every((d) => d >= 1 && d <= 9);
    for (let i = 0; i < 9; i++) {
      if (!ok(Array.from({ length: 9 }, (_, j) => board[i]?.[j] ?? 0))) return false;
      if (!ok(Array.from({ length: 9 }, (_, j) => board[j]?.[i] ?? 0))) return false;
      const r = Math.floor(i / 3) * 3;
      const c = (i % 3) * 3;
      const box: number[] = [];
      for (let dr = 0; dr < 3; dr++)
        for (let dc = 0; dc < 3; dc++) box.push(board[r + dr]?.[c + dc] ?? 0);
      if (!ok(box)) return false;
    }
    return true;
  };

  it('reports no solution, rather than filling it in and calling it solved', () => {
    // Rows 0 and 1 both read 123456789, so column 0 holds 1 twice before the search starts.
    const trace = sudokuSolver.run({ board: '123456789/123456789' });
    expect(panel(trace, 'result').solved).toBe(false);
    expect(messages(trace).at(-1)).toMatch(/already break a rule/);
    expect(isSolution(grid(trace))).toBe(false);
  });

  it('answers at once when the whole board is given and one digit is doubled', () => {
    const complete =
      '113456789/456789123/789123456/234567891/567891234/891234567/345678912/678912345/912345678';
    const trace = sudokuSolver.run({ board: complete });
    expect(panel(trace, 'result').solved).toBe(false);
    expect(panel(trace, 'result')['digits placed']).toBe(0);
    expect(trace.events.length).toBeLessThan(20);
  });

  it('does not search for what two squares have already settled', () => {
    // '11' used to go exponential and trip the engine's 20,000-step backstop, on an input whose
    // answer is available in no work at all.
    for (const board of [
      '11',
      '1/1',
      '123456789/1',
      '123456789/234567891',
      '123456789/891234567',
    ]) {
      const trace = sudokuSolver.run({ board });
      expect(panel(trace, 'result').solved, board).toBe(false);
      expect(trace.events.length, board).toBeLessThan(40);
    }
  });

  it('still solves the boards it hands out, and publishes a real solution', () => {
    let solved = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const input = sudokuSolver.generateInput(seed);
      const trace = sudokuSolver.run(input);
      const claimed = panel(trace, 'result').solved === true;
      if (!claimed) continue;
      solved++;
      const board = grid(trace);
      expect(isSolution(board), `seed ${String(seed)}`).toBe(true);
      // And it is a solution *of the given board*: every given square is unchanged.
      input.board.split('/').forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          const digit = Number(row.charAt(c));
          if (Number.isInteger(digit) && digit > 0) {
            expect(board[r]?.[c], `seed ${String(seed)} at ${String(r)},${String(c)}`).toBe(digit);
          }
        }
      });
    }
    expect(solved).toBeGreaterThan(5);
  });
});
