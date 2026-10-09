import { describe, expect, it } from 'vitest';
import { ratInMaze } from '@/algorithms/backtracking/ratInMaze';
import { sudokuSolver } from '@/algorithms/backtracking/sudoku';
import { wordSearch } from '@/algorithms/backtracking/wordSearch';
import { MOVES, parseLetters, parseMaze, parseSudoku } from '@/algorithms/backtracking/input';
import type { CellRef, GridSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'grid'>): GridSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const aux = (trace: Trace<'grid'>, name: string): Record<string, unknown> =>
  (last(trace).auxiliary[name]?.state ?? {}) as Record<string, unknown>;

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

/** The generators search for an input worth showing, so each seed is built once. */
function memo<T>(build: (seed: number) => T): (seed: number) => T {
  const cache = new Map<number, T>();
  return (seed) => {
    const hit = cache.get(seed);
    if (hit !== undefined) return hit;
    const made = build(seed);
    cache.set(seed, made);
    return made;
  };
}

const mazeFor = memo((seed: number) => ratInMaze.generateInput(seed));
const wordsFor = memo((seed: number) => wordSearch.generateInput(seed));
const puzzleFor = memo((seed: number) => sudokuSolver.generateInput(seed));

/** Breadth-first reachability, which says whether a route exists without saying which one. */
function reachable(maze: number[][]): boolean {
  const rows = maze.length;
  const cols = maze[0]?.length ?? 0;
  if (maze[0]?.[0] === 1 || maze[rows - 1]?.[cols - 1] === 1) return false;
  const seen = new Set(['0,0']);
  const queue: CellRef[] = [[0, 0]];
  while (queue.length > 0) {
    const cell = queue.shift();
    if (!cell) break;
    const [r, c] = cell;
    if (r === rows - 1 && c === cols - 1) return true;
    for (const [dr, dc] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nr = r + (dr ?? 0);
      const nc = c + (dc ?? 0);
      const k = `${String(nr)},${String(nc)}`;
      if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
      if (maze[nr]?.[nc] === 1 || seen.has(k)) continue;
      seen.add(k);
      queue.push([nr, nc]);
    }
  }
  return false;
}

const adjacent = (a: CellRef, b: CellRef): boolean =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

describe('Rat in a maze', () => {
  it('reports a route exactly when breadth-first search says one exists', () => {
    for (const seed of SEEDS) {
      const input = mazeFor(seed);
      const trace = ratInMaze.run(input);
      expect(aux(trace, 'result').reached, `seed ${String(seed)}`).toBe(
        reachable(parseMaze(input)),
      );
    }
  });

  it('leaves a real route marked: open cells, adjacent, corner to corner', () => {
    for (const seed of SEEDS) {
      const input = mazeFor(seed);
      const maze = parseMaze(input);
      const snapshot = last(ratInMaze.run(input));
      const path = snapshot.path;
      expect(path.length, `seed ${String(seed)}`).toBeGreaterThan(0);
      expect(path[0]).toEqual([0, 0]);
      expect(path[path.length - 1]).toEqual([maze.length - 1, (maze[0]?.length ?? 1) - 1]);
      for (const [r, c] of path) expect(maze[r]?.[c]).toBe(0);
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        if (a && b) expect(adjacent(a, b), `seed ${String(seed)} step ${String(i)}`).toBe(true);
      }
      expect(new Set(path.map(([r, c]) => `${String(r)},${String(c)}`)).size).toBe(path.length);
    }
  });

  it('undoes steps on every generated maze, and undoes exactly the ones not on the route', () => {
    // A maze the first guess walks straight through shows a depth-first search and no more.
    for (const seed of SEEDS) {
      const trace = ratInMaze.run(mazeFor(seed));
      const result = aux(trace, 'result');
      const undone = Number(result['steps undone']);
      expect(undone, `seed ${String(seed)}`).toBeGreaterThan(0);
      expect(last(trace).path.length + undone).toBe(
        Number(aux(trace, 'walk')['steps taken'] ?? result['steps taken']),
      );
    }
  });

  it('marks nothing when there is no way through', () => {
    const trace = ratInMaze.run({ maze: '..#/.##/##.' });
    expect(aux(trace, 'result').reached).toBe(false);
    expect(last(trace).path).toEqual([]);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = mazeFor(seed);
      const a = ratInMaze.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(ratInMaze.run(input).events));
      expectValidLineReferences(ratInMaze, a);
    }
  });
});

/** Every path of the right length, checked letter by letter. Exponential, but the grid is small. */
function existsByBruteForce(letters: string[][], word: string): boolean {
  const rows = letters.length;
  const cols = letters[0]?.length ?? 0;
  const walk = (r: number, c: number, i: number, seen: Set<string>): boolean => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
    const k = `${String(r)},${String(c)}`;
    if (seen.has(k) || letters[r]?.[c] !== word[i]) return false;
    if (i === word.length - 1) return true;
    seen.add(k);
    const ok = [
      [-1, 0],
      [0, -1],
      [0, 1],
      [1, 0],
    ].some(([dr, dc]) => walk(r + (dr ?? 0), c + (dc ?? 0), i + 1, seen));
    seen.delete(k);
    return ok;
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) if (walk(r, c, 0, new Set())) return true;
  return false;
}

/** The displayed line the retreat narration sits on: `used[r][c] = false`, the cell handed back. */
const RETREAT_LINE = 15;

const key = (r: number, c: number): string => `${String(r)},${String(c)}`;

/**
 * Can `word` from index `i` be spelled starting at (r, c) without reusing a claimed cell? This is
 * the claim the retreat narration makes about every neighbour, so the test can check it directly.
 */
function spellsOnwards(
  letters: string[][],
  word: string,
  r: number,
  c: number,
  i: number,
  claimed: Set<string>,
): boolean {
  const rows = letters.length;
  const cols = letters[0]?.length ?? 0;
  if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
  if (claimed.has(key(r, c)) || letters[r]?.[c] !== word[i]) return false;
  if (i === word.length - 1) return true;
  claimed.add(key(r, c));
  const ok = MOVES.some(([dr, dc]) => spellsOnwards(letters, word, r + dr, c + dc, i + 1, claimed));
  claimed.delete(key(r, c));
  return ok;
}

describe('Word search', () => {
  it('agrees with an exhaustive search that tries the directions in another order', () => {
    for (const seed of SEEDS) {
      const input = wordsFor(seed);
      const trace = wordSearch.run(input);
      expect(aux(trace, 'result').found, `seed ${String(seed)}: ${input.word}`).toBe(
        existsByBruteForce(parseLetters(input), input.word),
      );
    }
  });

  it('spells the word along the claimed path', () => {
    for (const seed of SEEDS) {
      const input = wordsFor(seed);
      const letters = parseLetters(input);
      const path = last(wordSearch.run(input)).path;
      expect(path.map(([r, c]) => letters[r]?.[c] ?? '').join('')).toBe(input.word);
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        if (a && b) expect(adjacent(a, b)).toBe(true);
      }
      expect(new Set(path.map(([r, c]) => `${String(r)},${String(c)}`)).size).toBe(path.length);
    }
  });

  it('gives letters back on every generated grid', () => {
    for (const seed of SEEDS) {
      const trace = wordSearch.run(wordsFor(seed));
      expect(
        Number(aux(trace, 'result')['letters given back']),
        `seed ${String(seed)}`,
      ).toBeGreaterThan(0);
    }
  });

  it('claims nothing when the word is not there', () => {
    const trace = wordSearch.run({ grid: 'ABC/DEF/GHI', word: 'ZZZ' });
    expect(aux(trace, 'result').found).toBe(false);
    expect(last(trace).path).toEqual([]);
  });

  it('gives the true reason for each retreat: no continuation, not a missing neighbour', () => {
    // Seed 1's grid, written out so the case cannot drift with the generator. The retreat from
    // (2, 4) used to be blamed on no neighbour carrying D, while two of them hold one.
    const inputs = [
      { grid: 'EDOOME/DWDMEA/WODAAD/ADMWDD/EMDMMO/MOEDED', word: 'MEADOW' },
      ...SEEDS.map((seed) => wordsFor(seed)),
    ];
    for (const input of inputs) {
      const letters = parseLetters(input);
      const word = input.word.trim().toUpperCase();
      const trace = wordSearch.run(input);
      let retreats = 0;
      trace.events.forEach((event, at) => {
        const said =
          event.line === RETREAT_LINE && event.message !== undefined
            ? /\((\d+), (\d+)\)\D+letter (\d+)/.exec(event.message)
            : null;
        if (!said || event.message === undefined) return;
        retreats++;
        const r = Number(said[1]);
        const c = Number(said[2]);
        const i = Number(said[3]) - 1;
        // The cell is handed back before the sentence is said, so the snapshot's path is what
        // lies behind it; adding the cell itself gives the claims the recursion was working under.
        const claimed = new Set((trace.snapshots[at]?.path ?? []).map(([pr, pc]) => key(pr, pc)));
        claimed.add(key(r, c));
        const onward = MOVES.some(([dr, dc]) =>
          spellsOnwards(letters, word, r + dr, c + dc, i + 1, new Set(claimed)),
        );
        expect(onward, event.message).toBe(false);
        const blamed = /no neighbour of \(\d+, \d+\) carries (\w)/i.exec(event.message);
        if (blamed) {
          const wanted = blamed[1];
          const carriers = MOVES.map(([dr, dc]) => letters[r + dr]?.[c + dc]).filter(
            (held) => held === wanted,
          );
          expect(carriers, event.message).toEqual([]);
        }
      });
      expect(retreats, `${input.grid} / ${word}`).toBeGreaterThan(0);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = wordsFor(seed);
      const a = wordSearch.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(wordSearch.run(input).events));
      expectValidLineReferences(wordSearch, a);
    }
  });
});

/** Every row, column and box holds 1..9 once. Says nothing about how the board was filled. */
function isValidSolution(grid: number[][]): boolean {
  const complete = (values: (number | undefined)[]): boolean =>
    new Set(values).size === 9 && values.every((v) => v !== undefined && v >= 1 && v <= 9);
  for (let i = 0; i < 9; i++) {
    if (!complete(Array.from({ length: 9 }, (_, j) => grid[i]?.[j]))) return false;
    if (!complete(Array.from({ length: 9 }, (_, j) => grid[j]?.[i]))) return false;
  }
  for (const br of [0, 3, 6])
    for (const bc of [0, 3, 6]) {
      const box = [];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) box.push(grid[br + i]?.[bc + j]);
      if (!complete(box)) return false;
    }
  return true;
}

const boardOf = (snapshot: GridSnapshot): number[][] =>
  snapshot.cells.map((row) => row.map((v) => (v === '' || v === null ? 0 : Number(v))));

describe('Sudoku solver', () => {
  it('finishes with a board that satisfies every rule', () => {
    for (const seed of SEEDS) {
      const trace = sudokuSolver.run(puzzleFor(seed));
      expect(aux(trace, 'result').solved, `seed ${String(seed)}`).toBe(true);
      expect(isValidSolution(boardOf(last(trace))), `seed ${String(seed)}`).toBe(true);
    }
  });

  it('never changes a given, on any frame', () => {
    for (const seed of SEEDS) {
      const input = puzzleFor(seed);
      const puzzle = parseSudoku(input);
      const trace = sudokuSolver.run(input);
      for (const snapshot of trace.snapshots) {
        const board = boardOf(snapshot);
        for (let r = 0; r < 9; r++)
          for (let c = 0; c < 9; c++)
            if (puzzle[r]?.[c] !== 0)
              expect(board[r]?.[c], `seed ${String(seed)} at ${String(r)},${String(c)}`).toBe(
                puzzle[r]?.[c],
              );
      }
    }
  });

  it('takes digits back on every generated puzzle', () => {
    // A puzzle whose blanks each have one candidate is filled in a single sweep, and the
    // page's whole subject — undoing a guess that turned out wrong — never appears.
    for (const seed of SEEDS) {
      const result = aux(sudokuSolver.run(puzzleFor(seed)), 'result');
      expect(Number(result['digits taken back']), `seed ${String(seed)}`).toBeGreaterThan(0);
      expect(Number(result['digits placed'])).toBeGreaterThan(Number(result['digits taken back']));
    }
  });

  it('reports a board that cannot be solved rather than solving it wrongly', () => {
    // Take a solved board, blank one cell, and copy its digit into its neighbour. The blank
    // now has no candidate at all: its row holds that digit and its box holds every other.
    const solved = boardOf(last(sudokuSolver.run(puzzleFor(1))));
    const broken = solved.map((row) => [...row]);
    const first = broken[0];
    const digit = first?.[0] ?? 1;
    if (first) {
      first[0] = 0;
      first[1] = digit;
    }
    const trace = sudokuSolver.run({
      board: broken.map((row) => row.map((v) => (v === 0 ? '.' : String(v))).join('')).join('/'),
    });
    expect(aux(trace, 'result').solved).toBe(false);
    expect(Number(aux(trace, 'result')['digits placed'])).toBe(0);
  });

  it('stays small enough to watch', () => {
    for (const seed of SEEDS) {
      const trace = sudokuSolver.run(puzzleFor(seed));
      expect(trace.events.length, `seed ${String(seed)}`).toBeLessThan(600);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = puzzleFor(seed);
      const a = sudokuSolver.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(sudokuSolver.run(input).events));
      expectValidLineReferences(sudokuSolver, a);
    }
  });
});
