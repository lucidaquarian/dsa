import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import {
  blockedCells,
  blockedGrid,
  generateGridPath,
  gridPathSchema,
  type GridPathInput,
} from './gridPathInput';
import { indexLabels } from './input';

const source = `function uniquePaths(blocked: boolean[][]): number {
  const R = blocked.length, C = blocked[0].length;
  const dp = blocked.map((row) => row.map(() => 0));
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      if (blocked[r][c]) continue;          // stays 0: no route passes through
      if (r === 0 && c === 0) { dp[0][0] = 1; continue; }
      const up = r > 0 ? dp[r - 1][c] : 0;
      const left = c > 0 ? dp[r][c - 1] : 0;
      dp[r][c] = up + left;
    }
  }
  return dp[R - 1][C - 1];
}
`;

/** Marker drawn in a blocked cell. One character, so it survives the smallest cell size. */
const WALL = 'X';

export const uniquePaths = defineAlgorithm({
  id: 'unique-paths',
  name: 'Unique paths with obstacles',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(R·C)', average: 'O(R·C)', worst: 'O(R·C)' },
    space: 'O(R·C)',
  },
  tags: ['bottom-up', '2d-table', 'grid-paths', 'counting'],
  source: { ts: source },
  inputSchema: gridPathSchema(5, 6, 7),
  generateInput: generateGridPath,
  run(input: GridPathInput) {
    const blocked = blockedGrid(input);
    const R = blocked.length;
    const C = blocked[0]?.length ?? 0;
    const walls = blockedCells(blocked);
    const t = GridTracer.fromCells(
      Array.from({ length: R }, () => Array.from({ length: C }, () => null)),
      { rowLabels: indexLabels(R), colLabels: indexLabels(C) },
    );
    const dp: number[][] = Array.from({ length: R }, () => Array.from({ length: C }, () => 0));

    t.line(2)
      .say(
        `A ${R} by ${C} grid with ${plural(walls.length, 'blocked cell')}, marked ${WALL}. Steps go right or down only, so a cell is entered from above or from the left and never from anywhere else.`,
      )
      .note('setup');
    for (const [r, c] of walls) t.setCell(r, c, WALL);
    t.line(6)
      .say(
        'A blocked cell keeps its count at zero. That zero is the whole trick: it flows on into every cell downstream of it exactly like a real count would.',
      )
      .highlightCell(walls, 'error');

    const done: CellRef[] = [];
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < C; c++) {
        if (blocked[r]?.[c] === true) {
          t.line(6)
            .say(`(${r}, ${c}) is blocked, so no route reaches it and its count stays 0.`)
            .pointer('cur', [r, c]);
          continue;
        }
        if (r === 0 && c === 0) {
          const row = dp[0];
          if (row) row[0] = 1;
          t.line(7)
            .say('The start is reached one way: by standing on it, having made no moves at all.')
            .pointer('cur', [0, 0]);
          t.setCell(0, 0, 1);
          done.push([0, 0]);
          t.highlightCell(done, 'visited');
          continue;
        }
        const up = r > 0 ? (dp[r - 1]?.[c] ?? 0) : 0;
        const left = c > 0 ? (dp[r]?.[c - 1] ?? 0) : 0;
        const sources: CellRef[] = [];
        if (r > 0) sources.push([r - 1, c]);
        if (c > 0) sources.push([r, c - 1]);
        const total = up + left;
        // The edges are where the propagation is easiest to see: one dead neighbour is the
        // whole answer there, so the narration names the wall rather than repeating the sum.
        const edge =
          total === 0 && (r === 0 || c === 0)
            ? ` The only way in is along the edge, and it is walled off, so everything past this point in ${r === 0 ? 'row 0' : 'column 0'} is 0 too.`
            : '';
        t.line(10)
          .say(
            `(${r}, ${c}): ${up} from above and ${left} from the left, so ${plural(total, 'route')} in total.${edge}`,
          )
          .pointer('cur', [r, c]);
        t.dependency([r, c], sources);
        const row = dp[r];
        if (row) row[c] = total;
        t.setCell(r, c, total);
        done.push([r, c]);
        t.highlightCell(done, 'visited');
      }
    }
    t.pointer('cur', null);

    const answer = dp[R - 1]?.[C - 1] ?? 0;
    t.line(13)
      .say(
        answer === 0
          ? `No route reaches the far corner: the obstacles cut the grid in two.`
          : `The far corner is reached by ${plural(answer, 'route')}, counted without ever drawing a single one of them.`,
      )
      // A highlight group replaces the whole group for its style, so the dead corner has to be
      // added to the walls rather than emitted on its own: otherwise the obstacles lose their
      // colour on the very frame that explains them. `blockedGrid` rules this case out today.
      .highlightCell(
        answer === 0 ? [...walls, [R - 1, C - 1]] : [[R - 1, C - 1]],
        answer === 0 ? 'error' : 'found',
      );
    t.auxiliary('result', 'map', { routes: answer, blocked: walls.length, cells: R * C });
    return t.finish();
  },
});
