import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { MOVES, mazeSchema, generateMaze, type MazeInput, parseMaze } from './input';

const source = `function solve(maze: number[][], r: number, c: number): boolean {
  if (r < 0 || c < 0 || r >= n || c >= n) return false;      // off the board
  if (maze[r][c] === WALL || path[r][c]) return false;       // blocked, or already on the path
  path[r][c] = true;                                         // take the step
  if (r === n - 1 && c === n - 1) return true;               // arrived
  for (const [dr, dc] of MOVES) {
    if (solve(maze, r + dr, c + dc)) return true;            // that way worked
  }
  path[r][c] = false;                                        // undo it and try elsewhere
  return false;
}
`;

export const ratInMaze = defineAlgorithm({
  id: 'rat-in-a-maze',
  name: 'Rat in a maze',
  category: 'backtracking',
  structure: 'grid',
  complexity: {
    time: { best: 'O(R·C)', average: 'O(4^(R·C))', worst: 'O(4^(R·C))' },
    space: 'O(R·C)',
  },
  tags: ['backtracking', 'grid', 'dfs'],
  source: { ts: source },
  inputSchema: mazeSchema,
  generateInput: (seed) => generateMaze(seed),
  run(input: MazeInput) {
    const maze = parseMaze(input);
    const rows = maze.length;
    const cols = maze[0]?.length ?? 0;
    const cells: CellValue[][] = maze.map((row) => row.map((v) => (v === 1 ? '#' : '')));
    const t = GridTracer.fromCells(cells);
    const goal: CellRef = [rows - 1, cols - 1];

    const path: CellRef[] = [];
    const onPath = new Set<string>();
    const key = (r: number, c: number) => `${String(r)},${String(c)}`;
    let steps = 0;
    let retreats = 0;

    const show = (): void => {
      t.auxiliary('walk', 'map', {
        'on the path': path.length,
        'steps taken': steps,
        'steps undone': retreats,
      });
    };

    t.line(2)
      .say(
        'The rat starts top-left and wants the bottom-right corner, moving only through open ' +
          'squares. There is no way to tell a good move from a bad one in advance, so it takes ' +
          'one and finds out — and the finding out is the whole method.',
      )
      .pointer('goal', goal);
    show();

    const solve = (r: number, c: number): boolean => {
      if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
      if (maze[r]?.[c] === 1) {
        t.line(3)
          .say(`(${String(r)}, ${String(c)}) is a wall.`)
          .highlightCell([[r, c]], 'muted');
        return false;
      }
      if (onPath.has(key(r, c))) {
        t.line(3)
          .say(
            `(${String(r)}, ${String(c)}) is already on the path; going back on itself would loop.`,
          )
          .highlightCell([[r, c]], 'muted');
        return false;
      }

      steps++;
      path.push([r, c]);
      onPath.add(key(r, c));
      t.line(4)
        .say(`Step onto (${String(r)}, ${String(c)}).`)
        .pathCell(path.map(([pr, pc]) => [pr, pc]));
      t.pointer('rat', [r, c]);
      show();

      if (r === rows - 1 && c === cols - 1) {
        t.line(5)
          .say('That is the corner. Every square still on the path is part of a route that works.')
          .highlightCell([[r, c]], 'found');
        return true;
      }

      for (const [dr, dc] of MOVES) {
        if (solve(r + dr, c + dc)) return true;
      }

      retreats++;
      path.pop();
      onPath.delete(key(r, c));
      t.line(9)
        .say(
          `Every move from (${String(r)}, ${String(c)}) failed, so this square is not on any ` +
            'route. Undo the step — leaving it marked would claim a path that does not exist.',
        )
        .pathCell(path.map(([pr, pc]) => [pr, pc]));
      t.highlightCell([[r, c]], 'error');
      show();
      return false;
    };

    const solved = solve(0, 0);
    t.pointer('rat', null);
    t.highlightCell([], 'muted');
    t.highlightCell([], 'error');

    if (solved) {
      t.line(5)
        .say(
          `A route of ${plural(path.length, 'square')} is left marked. It took ${plural(steps, 'step')}, ` +
            `${plural(retreats, 'of which was undone', 'of which were undone')} — the marks that ` +
            'survive are exactly the ones never undone.',
        )
        .highlightCell(path, 'path');
      t.auxiliary('result', 'map', {
        reached: true,
        'route length': path.length,
        'steps undone': retreats,
      });
      return t.finish();
    }

    t.line(10)
      .say(
        `Nothing is left marked: every step taken was undone. After ${plural(steps, 'step')} the ` +
          'rat has proved there is no route, which is a different result from not having found one.',
      )
      .note('no route');
    t.auxiliary('result', 'map', {
      reached: false,
      'steps taken': steps,
      'steps undone': retreats,
    });
    return t.finish();
  },
});
