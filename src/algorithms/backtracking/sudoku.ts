import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import {
  allowed,
  firstEmpty,
  generateSudoku,
  parseSudoku,
  sudokuSchema,
  type SudokuInput,
} from './input';

const source = `function solve(board: number[][]): boolean {
  if (!consistent(board)) return false;   // the squares given already break a rule
  return fill(board);                     // checked once, not once per guess
}

function fill(board: number[][]): boolean {
  const cell = firstEmpty(board);
  if (cell === null) return true;                   // nothing left to fill
  const [r, c] = cell;
  for (let d = 1; d <= 9; d++) {
    if (!allowed(board, r, c, d)) continue;         // its row, column, or box has d already
    board[r][c] = d;                                // commit to the guess
    if (fill(board)) return true;
    board[r][c] = 0;                                // it led nowhere, so take it back
  }
  return false;                                     // no digit fits here at all
}
`;

export const sudokuSolver = defineAlgorithm({
  id: 'sudoku-solver',
  name: 'Sudoku solver',
  category: 'backtracking',
  structure: 'grid',
  complexity: {
    time: { best: 'O(1)', average: 'O(9^b)', worst: 'O(9^b)' },
    space: 'O(b)',
  },
  tags: ['backtracking', 'grid', 'constraints'],
  source: { ts: source },
  inputSchema: sudokuSchema,
  generateInput: (seed) => generateSudoku(seed),
  run(input: SudokuInput) {
    const board = parseSudoku(input);
    const cells: CellValue[][] = board.map((row) => row.map((v) => (v === 0 ? '' : v)));
    const t = GridTracer.fromCells(cells);
    const givens: CellRef[] = [];
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++) if (board[r]?.[c] !== 0) givens.push([r, c]);
    const blanks = 81 - givens.length;

    let placements = 0;
    let retreats = 0;
    let deepest = 0;

    const show = (): void => {
      t.auxiliary('search', 'map', {
        'digits placed': placements,
        'digits taken back': retreats,
        'blanks left': board.flat().filter((v) => v === 0).length,
      });
    };

    t.line(7)
      .say(
        `${plural(blanks, 'square')} to fill, and no arithmetic that gives any of them away. ` +
          'The method is to guess the first digit that breaks no rule, carry on as though it ' +
          'were right, and take it back the moment the rest of the board says otherwise.',
      )
      .highlightCell(givens, 'muted');
    show();

    /**
     * A rule the givens already break, as the two squares that break it.
     *
     * `allowed` asks whether a *candidate* digit clashes with what is written, so a clash that
     * is already there among the givens is never noticed — and `firstEmpty` returning null was
     * taken as proof of a solution. Two identical full rows are the shape where that bites
     * hardest: every blank still has a locally legal digit, the search runs to the end, and the
     * page declared a board solved whose nine columns each repeat a digit. A complete board with
     * one digit doubled was declared solved in seven events without a single placement, and
     * `{"board":"11"}` — where the answer is available in no work at all — sent the search
     * exponential and tripped the engine's 20,000-step backstop instead.
     */
    const clash = (): { digit: number; cells: CellRef[]; group: string } | null => {
      const look = (
        group: string,
        at: (i: number) => CellRef,
      ): { digit: number; cells: CellRef[]; group: string } | null => {
        const seen = new Map<number, CellRef>();
        for (let i = 0; i < 9; i++) {
          const [r, c] = at(i);
          const digit = board[r]?.[c] ?? 0;
          if (digit === 0) continue;
          const first = seen.get(digit);
          if (first !== undefined) return { digit, cells: [first, [r, c]], group };
          seen.set(digit, [r, c]);
        }
        return null;
      };
      for (let i = 0; i < 9; i++) {
        const row = look(`row ${String(i + 1)}`, (j) => [i, j]);
        if (row !== null) return row;
        const column = look(`column ${String(i + 1)}`, (j) => [j, i]);
        if (column !== null) return column;
        const box = look(
          `the box at row ${String(Math.floor(i / 3) * 3 + 1)}, column ${String((i % 3) * 3 + 1)}`,
          (j) => [Math.floor(i / 3) * 3 + Math.floor(j / 3), (i % 3) * 3 + (j % 3)],
        );
        if (box !== null) return box;
      }
      return null;
    };

    const broken = clash();
    if (broken !== null) {
      t.line(2)
        .say(
          `The squares that were given already break a rule: ${broken.group} holds ` +
            `${String(broken.digit)} twice. Nothing put in the blanks can mend that, so this ` +
            'board has no solution and there is nothing to search.',
        )
        .highlightCell(broken.cells, 'error');
      t.auxiliary('result', 'map', { solved: false, 'digits placed': 0 });
      return t.finish();
    }

    const solve = (depth: number): boolean => {
      deepest = Math.max(deepest, depth);
      const cell = firstEmpty(board);
      if (cell === null) return true;
      const [r, c] = cell;
      t.line(7)
        .say(`The first blank left is (${String(r)}, ${String(c)}).`)
        .pointer('cell', [r, c]);

      const candidates: number[] = [];
      for (let d = 1; d <= 9; d++) if (allowed(board, r, c, d)) candidates.push(d);
      if (candidates.length === 0) {
        t.line(11)
          .say(
            `Every digit is already in this square's row, column or box. Nothing can go here, ` +
              'so some earlier guess was wrong.',
          )
          .highlightCell([[r, c]], 'error');
        return false;
      }

      t.line(11)
        .say(
          `Digits ${candidates.join(', ')} break no rule here. They are not answers — only the ` +
            'ones not yet ruled out.',
        )
        .highlightCell([[r, c]], 'compare');

      for (const d of candidates) {
        const row = board[r];
        if (!row) break;
        row[c] = d;
        placements++;
        t.line(12)
          .say(`Try ${String(d)} at (${String(r)}, ${String(c)}).`)
          .setCell(r, c, d);
        show();
        if (solve(depth + 1)) return true;
        row[c] = 0;
        retreats++;
        t.line(14)
          .say(
            `Filling (${String(r)}, ${String(c)}) with ${String(d)} left the board unsolvable, ` +
              'so it was not the answer. Blank it again and try the next digit.',
          )
          .setCell(r, c, '');
        t.highlightCell([[r, c]], 'error');
        show();
      }

      t.line(16)
        .say(`No digit works at (${String(r)}, ${String(c)}). Hand the failure back up.`)
        .note('dead end');
      return false;
    };

    const solved = solve(0);
    t.pointer('cell', null);
    t.highlightCell([], 'compare');
    t.highlightCell([], 'error');

    if (solved) {
      const filled: CellRef[] = [];
      for (let r = 0; r < 9; r++)
        for (let c = 0; c < 9; c++)
          if (!givens.some(([gr, gc]) => gr === r && gc === c)) filled.push([r, c]);
      t.line(8)
        .say(
          `No blanks left, so the board is solved. ${plural(placements, 'digit')} went in and ` +
            `${String(retreats)} came back out; the ${String(blanks)} that stayed are the answer.`,
        )
        .highlightCell(filled, 'found');
      t.auxiliary('result', 'map', {
        solved: true,
        'digits placed': placements,
        'digits taken back': retreats,
        'deepest guess': deepest,
      });
      return t.finish();
    }

    t.line(16)
      .say(
        `Every digit was tried in every order the rules allow and none of them worked, so this ` +
          `board has no solution. ${plural(placements, 'digit')} went in and all of them came out.`,
      )
      .note('unsolvable');
    t.auxiliary('result', 'map', { solved: false, 'digits placed': placements });
    return t.finish();
  },
});
