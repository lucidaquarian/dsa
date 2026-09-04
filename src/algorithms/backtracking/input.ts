import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

/** Down, right, up, left. The order decides which route is found first, not whether one is. */
export const MOVES: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

export interface MazeInput {
  maze: string;
}

const SIZE = 7;

export const mazeSchema: InputSchema = {
  fields: [
    {
      kind: 'string',
      key: 'maze',
      label: 'Maze, rows separated by / (# is a wall)',
      maxLength: 120,
      default: '.....##/##...#./##..#.#/##....#/.#.##../...#.#./.####..',
    },
  ],
};

/** Rows of 0 (open) and 1 (wall). Ragged input is squared off against the first row. */
export function parseMaze(input: MazeInput): number[][] {
  const rows = input.maze
    .split('/')
    .map((row) => row.trim())
    .filter((row) => row.length > 0);
  if (rows.length === 0) return [[0]];
  const width = Math.max(1, rows[0]?.length ?? 1);
  return rows.map((row) => Array.from({ length: width }, (_, c) => (row[c] === '#' ? 1 : 0)));
}

const format = (grid: number[][]): string =>
  grid.map((row) => row.map((v) => (v === 1 ? '#' : '.')).join('')).join('/');

/**
 * Depth-first walk in the page's move order, counting the steps it undoes. The page emits the
 * same walk as a trace; this is only used to reject mazes before they are shown, and the test
 * asserts against what the page itself reports.
 */
export function walkStats(grid: number[][]): { solved: boolean; steps: number; retreats: number } {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const on = new Set<string>();
  let steps = 0;
  let retreats = 0;
  const go = (r: number, c: number): boolean => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
    if (grid[r]?.[c] === 1 || on.has(`${String(r)},${String(c)}`)) return false;
    steps++;
    on.add(`${String(r)},${String(c)}`);
    if (r === rows - 1 && c === cols - 1) return true;
    for (const [dr, dc] of MOVES) if (go(r + dr, c + dc)) return true;
    retreats++;
    on.delete(`${String(r)},${String(c)}`);
    return false;
  };
  return { solved: go(0, 0), steps, retreats };
}

/**
 * A maze with a route through it and enough blind alleys to need undoing. A maze the walk
 * solves on its first guess shows a depth-first search and nothing else — the retreat is the
 * part of backtracking worth watching, so mazes that never force one are rejected.
 */
export function generateMaze(seed: number): MazeInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 400; attempt++) {
    const grid: number[][] = Array.from({ length: SIZE }, () =>
      Array.from({ length: SIZE }, () => 1),
    );
    // Carve one guaranteed route, so there is always something to find.
    const moves = [
      ...Array.from({ length: SIZE - 1 }, () => [1, 0] as const),
      ...Array.from({ length: SIZE - 1 }, () => [0, 1] as const),
    ];
    for (let i = moves.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      const a = moves[i];
      const b = moves[j];
      if (a && b) {
        moves[i] = b;
        moves[j] = a;
      }
    }
    let r = 0;
    let c = 0;
    const row0 = grid[0];
    if (row0) row0[0] = 0;
    for (const [dr, dc] of moves) {
      r += dr;
      c += dc;
      const row = grid[r];
      if (row) row[c] = 0;
    }
    // Then open some of the rest, which is where the blind alleys come from.
    for (let i = 0; i < SIZE; i++)
      for (let j = 0; j < SIZE; j++) {
        const row = grid[i];
        if (row?.[j] === 1 && rng.next() < 0.34) row[j] = 0;
      }
    const stats = walkStats(grid);
    if (stats.solved && stats.retreats >= 5 && stats.steps <= 60) return { maze: format(grid) };
  }
  // Verified to force six retreats, so even the fallback shows the method.
  return { maze: '.....##/##...#./##..#.#/##....#/.#.##../...#.#./.####..' };
}

export interface WordSearchInput {
  grid: string;
  word: string;
}

const WORDS = ['GARDEN', 'BRANCH', 'SEARCH', 'PLANTS', 'ORCHID', 'MEADOW', 'FLOWER', 'ACORNS'];
const GRID_SIZE = 6;

export const wordSearchSchema: InputSchema = {
  fields: [
    {
      kind: 'string',
      key: 'grid',
      label: 'Letters, rows separated by /',
      maxLength: 120,
      default: 'OSSOAA/AANASS/NOOSNN/SCRNRO/RSSNAC/ARSACN',
    },
    { kind: 'string', key: 'word', label: 'Word to find', maxLength: 12, default: 'ACORNS' },
  ],
};

export function parseLetters(input: WordSearchInput): string[][] {
  const rows = input.grid
    .split('/')
    .map((row) => row.trim().toUpperCase())
    .filter((row) => row.length > 0);
  if (rows.length === 0) return [['A']];
  const width = Math.max(1, rows[0]?.length ?? 1);
  return rows.map((row) => Array.from({ length: width }, (_, c) => row[c] ?? '.'));
}

/** Depth-first search for `word`, counting the letters it takes back. Mirrors the page's order. */
export function searchStats(
  letters: string[][],
  word: string,
): { found: boolean; tries: number; undone: number; starts: number } {
  const rows = letters.length;
  const cols = letters[0]?.length ?? 0;
  const used = new Set<string>();
  let tries = 0;
  let undone = 0;
  let starts = 0;
  const go = (r: number, c: number, i: number): boolean => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
    if (used.has(`${String(r)},${String(c)}`) || letters[r]?.[c] !== word[i]) return false;
    tries++;
    used.add(`${String(r)},${String(c)}`);
    if (i === word.length - 1) return true;
    for (const [dr, dc] of MOVES) if (go(r + dr, c + dc, i + 1)) return true;
    undone++;
    used.delete(`${String(r)},${String(c)}`);
    return false;
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (letters[r]?.[c] !== word[0]) continue;
      starts++;
      if (go(r, c, 0)) return { found: true, tries, undone, starts };
    }
  return { found: false, tries, undone, starts };
}

/**
 * A grid with the word planted along a winding path, plus at least one false start: a cell
 * holding the first letter that leads nowhere. Without one the search walks straight to the
 * answer and never takes a letter back, which is the step the page exists to show.
 */
export function generateWordSearch(seed: number): WordSearchInput {
  const rng = createRng(seed);
  const word = WORDS[rng.int(0, WORDS.length - 1)] ?? 'GARDEN';
  const letters = word.split('');
  for (let attempt = 0; attempt < 200; attempt++) {
    const grid: (string | null)[][] = Array.from({ length: GRID_SIZE }, () =>
      Array.from({ length: GRID_SIZE }, () => null),
    );
    // Plant the word along a self-avoiding walk, so the answer is a real snake and not a row.
    let r = rng.int(0, GRID_SIZE - 1);
    let c = rng.int(0, GRID_SIZE - 1);
    const row0 = grid[r];
    if (!row0) continue;
    row0[c] = letters[0] ?? 'A';
    let planted = true;
    for (let i = 1; i < letters.length; i++) {
      const options = MOVES.map(([dr, dc]) => [r + dr, c + dc] as const).filter(
        ([nr, nc]) =>
          nr >= 0 && nc >= 0 && nr < GRID_SIZE && nc < GRID_SIZE && grid[nr]?.[nc] === null,
      );
      const next = options[rng.int(0, Math.max(0, options.length - 1))];
      if (options.length === 0 || !next) {
        planted = false;
        break;
      }
      [r, c] = next;
      const row = grid[r];
      if (!row) {
        planted = false;
        break;
      }
      row[c] = letters[i] ?? 'A';
    }
    if (!planted) continue;
    // Fill the rest from the word's own letters, which is what makes false trails likely.
    const pool = [...new Set(letters)];
    for (let i = 0; i < GRID_SIZE; i++)
      for (let j = 0; j < GRID_SIZE; j++) {
        const row = grid[i];
        if (row?.[j] === null) row[j] = pool[rng.int(0, pool.length - 1)] ?? 'A';
      }
    const solid = grid.map((row) => row.map((ch) => ch ?? 'A'));
    const stats = searchStats(solid, word);
    if (stats.found && stats.undone >= 3 && stats.tries <= 70)
      return { grid: solid.map((row) => row.join('')).join('/'), word };
  }
  // Verified to need six letters taken back before the word is found.
  return { grid: 'OSSOAA/AANASS/NOOSNN/SCRNRO/RSSNAC/ARSACN', word: 'ACORNS' };
}

export interface SudokuInput {
  board: string;
}

export const sudokuSchema: InputSchema = {
  fields: [
    {
      kind: 'string',
      key: 'board',
      label: 'Board, rows separated by / (. is blank)',
      maxLength: 120,
      default:
        '879236.../.15978263/63.514.87/28736519./941782.56/.63149728/15.4978.2/3286.1479/79.82.6..',
    },
  ],
};

/** Rows of 0 (blank) and 1..9. Short or ragged rows are padded with blanks. */
export function parseSudoku(input: SudokuInput): number[][] {
  const rows = input.board
    .split('/')
    .map((row) => row.trim())
    .filter((row) => row.length > 0);
  return Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 9 }, (_, c) => {
      const ch = rows[r]?.[c] ?? '.';
      const digit = Number(ch);
      return Number.isInteger(digit) && digit >= 1 && digit <= 9 ? digit : 0;
    }),
  );
}

export const formatSudoku = (grid: number[][]): string =>
  grid.map((row) => row.map((v) => (v === 0 ? '.' : String(v))).join('')).join('/');

export function allowed(grid: number[][], r: number, c: number, d: number): boolean {
  for (let i = 0; i < 9; i++) {
    if (grid[r]?.[i] === d || grid[i]?.[c] === d) return false;
  }
  const br = r - (r % 3);
  const bc = c - (c % 3);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) if (grid[br + i]?.[bc + j] === d) return false;
  return true;
}

export function firstEmpty(grid: number[][]): [number, number] | null {
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (grid[r]?.[c] === 0) return [r, c];
  return null;
}

/** Row-major, digits in order: the same schedule the page walks, used to reject dull puzzles. */
export function solveStats(grid: number[][]): {
  solved: boolean;
  placements: number;
  retreats: number;
} {
  const work = grid.map((row) => [...row]);
  let placements = 0;
  let retreats = 0;
  const go = (): boolean => {
    const cell = firstEmpty(work);
    if (cell === null) return true;
    const [r, c] = cell;
    for (let d = 1; d <= 9; d++) {
      if (!allowed(work, r, c, d)) continue;
      const row = work[r];
      if (!row) continue;
      row[c] = d;
      placements++;
      if (go()) return true;
      row[c] = 0;
      retreats++;
    }
    return false;
  };
  return { solved: go(), placements, retreats };
}

/** How many solutions a board has, stopping at two — enough to tell unique from ambiguous. */
export function countSolutions(grid: number[][], cap = 2): number {
  const work = grid.map((row) => [...row]);
  let found = 0;
  const go = (): void => {
    if (found >= cap) return;
    const cell = firstEmpty(work);
    if (cell === null) {
      found++;
      return;
    }
    const [r, c] = cell;
    for (let d = 1; d <= 9 && found < cap; d++) {
      if (!allowed(work, r, c, d)) continue;
      const row = work[r];
      if (!row) continue;
      row[c] = d;
      go();
      row[c] = 0;
    }
  };
  go();
  return found;
}

const BASE = [
  [1, 2, 3, 4, 5, 6, 7, 8, 9],
  [4, 5, 6, 7, 8, 9, 1, 2, 3],
  [7, 8, 9, 1, 2, 3, 4, 5, 6],
  [2, 3, 4, 5, 6, 7, 8, 9, 1],
  [5, 6, 7, 8, 9, 1, 2, 3, 4],
  [8, 9, 1, 2, 3, 4, 5, 6, 7],
  [3, 4, 5, 6, 7, 8, 9, 1, 2],
  [6, 7, 8, 9, 1, 2, 3, 4, 5],
  [9, 1, 2, 3, 4, 5, 6, 7, 8],
];

/**
 * A puzzle with one solution, few enough blanks to watch, and enough of them interlocking that
 * the search has to take a digit back. A board whose blanks each have a single candidate is
 * solved by one sweep and shows no backtracking at all, which is the point of the page.
 */
export function generateSudoku(seed: number): SudokuInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 200; attempt++) {
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = digits.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      const a = digits[i];
      const b = digits[j];
      if (a !== undefined && b !== undefined) {
        digits[i] = b;
        digits[j] = a;
      }
    }
    const full = BASE.map((row) => row.map((v) => digits[v - 1] ?? v));
    // Swap rows and columns inside their bands, which keeps every constraint satisfied.
    for (const band of [0, 3, 6]) {
      const i = band + rng.int(0, 2);
      const j = band + rng.int(0, 2);
      const ri = full[i];
      const rj = full[j];
      if (ri && rj) {
        full[i] = rj;
        full[j] = ri;
      }
      const ci = band + rng.int(0, 2);
      const cj = band + rng.int(0, 2);
      for (const row of full) {
        const a = row[ci];
        const b = row[cj];
        if (a !== undefined && b !== undefined) {
          row[ci] = b;
          row[cj] = a;
        }
      }
    }
    const puzzle = full.map((row) => [...row]);
    const order = Array.from({ length: 81 }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      const a = order[i];
      const b = order[j];
      if (a !== undefined && b !== undefined) {
        order[i] = b;
        order[j] = a;
      }
    }
    let blanks = 0;
    for (const index of order) {
      if (blanks >= 16) break;
      const r = Math.floor(index / 9);
      const c = index % 9;
      const row = puzzle[r];
      if (!row || row[c] === 0) continue;
      const kept = row[c];
      row[c] = 0;
      if (countSolutions(puzzle) === 1) blanks++;
      else row[c] = kept ?? 0;
    }
    const stats = solveStats(puzzle);
    if (stats.solved && stats.retreats >= 3 && stats.placements <= 90)
      return { board: formatSudoku(puzzle) };
  }
  // Verified to have one solution, sixteen blanks, and five digits taken back.
  return {
    board:
      '879236.../.15978263/63.514.87/28736519./941782.56/.63149728/15.4978.2/3286.1479/79.82.6..',
  };
}
