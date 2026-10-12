import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { createGraphSnapshot } from '@/engine/reducers/graph';
import { createGridSnapshot } from '@/engine/reducers/grid';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, EventMap, PanelEvent } from '@/engine/trace';
import { generateQueens, queensSchema, type QueensInput } from './divideInput';

const source = `function solve(cols: number[], row: number, n: number): boolean {
  if (row === n) return true;                       // every row holds a queen
  for (let col = 0; col < n; col++) {
    if (attacked(cols, row, col)) continue;         // a queen already covers this square
    cols[row] = col;                                // commit to the guess and go one row down
    if (solve(cols, row + 1, n)) return true;
    cols[row] = -1;                                 // that column led nowhere, so take her back
  }
  return false;                                     // nothing fits, so an earlier row is wrong
}

function attacked(cols: number[], row: number, col: number): boolean {
  for (let r = 0; r < row; r++) {
    const c = cols[r];
    if (c === col || row - r === Math.abs(col - c)) return true;
  }
  return false;
}
`;

const BOARD = 'board';
const TREE = 'tree';

const board = (event: EventMap['grid']): PanelEvent => ({ name: BOARD, kind: 'grid', event });
const tree = (event: EventMap['graph']): PanelEvent => ({ name: TREE, kind: 'graph', event });

/** Does a queen at (row, col) share a column or a diagonal with any of the rows above it? */
function attacked(cols: readonly number[], row: number, col: number): boolean {
  return cols.some((c, r) => c === col || row - r === Math.abs(col - c));
}

/**
 * Where every node of the search tree will be drawn, keyed by the column sequence that reaches
 * it. The tree branches by column, so it is n-ary and cannot go on the binary tree renderer; the
 * graph renderer takes fixed positions and uses them as-is, which is what this supplies. The
 * search is walked once here for the shape alone — the run below walks it again for real.
 */
function layout(n: number): Map<string, { x: number; y: number }> {
  const children = new Map<string, string[]>([['', []]]);
  const depth = new Map<string, number>([['', 0]]);
  const cols: number[] = [];
  let deepest = 0;
  const walk = (row: number): boolean => {
    if (row === n) return true;
    const parent = cols.join(',');
    for (let col = 0; col < n; col++) {
      if (attacked(cols, row, col)) continue;
      cols.push(col);
      const key = cols.join(',');
      children.get(parent)?.push(key);
      children.set(key, []);
      depth.set(key, row + 1);
      deepest = Math.max(deepest, row + 1);
      if (walk(row + 1)) return true;
      cols.pop();
    }
    return false;
  };
  walk(0);

  // Leaves take consecutive columns of the drawing; a parent sits over the middle of its children.
  let slot = 0;
  const across = new Map<string, number>();
  const place = (key: string): number => {
    const kids = children.get(key) ?? [];
    if (kids.length === 0) {
      across.set(key, slot);
      return slot++;
    }
    const spread = kids.map(place);
    const middle = (Math.min(...spread) + Math.max(...spread)) / 2;
    across.set(key, middle);
    return middle;
  };
  place('');

  const span = Math.max(1, slot - 1);
  const out = new Map<string, { x: number; y: number }>();
  for (const [key, x] of across) {
    out.set(key, {
      x: slot <= 1 ? 0.5 : x / span,
      y: deepest === 0 ? 0.5 : (depth.get(key) ?? 0) / deepest,
    });
  }
  return out;
}

export const nQueens = defineAlgorithm({
  id: 'n-queens',
  name: 'N-queens',
  category: 'backtracking',
  structure: 'composite',
  complexity: {
    time: { best: 'O(n²)', average: 'O(n!)', worst: 'O(n!)' },
    space: 'O(n)',
  },
  tags: ['backtracking', 'grid', 'search-tree', 'constraints'],
  source: { ts: source },
  inputSchema: queensSchema,
  generateInput: (seed) => generateQueens(seed),
  run(input: QueensInput) {
    const n = Math.max(3, Math.min(7, Math.round(input.n)));
    const spots = layout(n);
    const t = CompositeTracer.of(
      [
        {
          name: BOARD,
          kind: 'grid',
          title: 'Board',
          state: createGridSnapshot(n, n, {
            rowLabels: Array.from({ length: n }, (_, r) => `r${r}`),
            colLabels: Array.from({ length: n }, (_, c) => `c${c}`),
          }),
        },
        {
          name: TREE,
          kind: 'graph',
          title: 'Search tree (one node per queen placed)',
          state: createGraphSnapshot({
            directed: true,
            weighted: false,
            nodes: [{ id: 'root', label: 'top', pos: spots.get('') ?? { x: 0.5, y: 0 } }],
            edges: [],
          }),
        },
      ],
      { weights: [2, 3], direction: 'row' },
    );

    const cols: number[] = [];
    const ids: string[] = ['root'];
    const queens = (): CellRef[] => cols.map((c, r) => [r, c] as CellRef);
    const spot = (key: string) => spots.get(key) ?? { x: 0.5, y: 0.5 };
    let placed = 0;
    let backtracks = 0;

    t.line(3)
      .say(
        `Two queens attack each other along a row, a column or a diagonal, so no row can hold ` +
          `more than one and every solution is a choice of one column per row. Taking the rows ` +
          `in turn builds that in, so the check on a square only has to test columns and ` +
          `diagonals. That is ${String(n)}^${String(n)} arrangements to sift; the board on the ` +
          'left holds the guess being tried and the tree on the right records every guess ever ' +
          'made, one node per queen placed and one branch per column tried.',
      )
      .note('start');

    const solve = (row: number): boolean => {
      if (row === n) {
        t.line(2)
          .say(
            `There is no row ${String(n)}, so every row already holds a queen and none of them ` +
              'attack each other. This is a solution, and the search stops at the first one.',
          )
          .note('solved');
        return true;
      }
      const parent = ids[ids.length - 1] ?? 'root';
      const covered: number[] = [];
      const free: number[] = [];
      for (let col = 0; col < n; col++) (attacked(cols, row, col) ? covered : free).push(col);
      t.line(4)
        .say(
          covered.length === 0
            ? `Row ${String(row)} is untouched: all ${String(n)} columns are open.`
            : `In row ${String(row)}, ${plural(covered.length, 'column')} ` +
                `(${covered.join(', ')}) already lie on a queen's column or diagonal. That leaves ` +
                (free.length === 0
                  ? 'nothing to try.'
                  : `${free.join(', ')} to try — candidates, not answers.`),
        )
        .panels(
          board({
            type: 'highlightCell',
            cells: covered.map((col) => [row, col] as CellRef),
            style: 'muted',
          }),
        );

      for (const col of free) {
        cols.push(col);
        placed++;
        const key = cols.join(',');
        const id = `q${String(placed)}`;
        ids.push(id);
        t.line(5)
          .say(`Try a queen at row ${String(row)}, column ${String(col)}, and go one row down.`)
          .panels(
            board({ type: 'setCell', row, col, value: 'Q' }),
            tree({ type: 'addNode', id, label: `c${String(col)}`, pos: spot(key) }),
            tree({ type: 'addEdge', id: `e${String(placed)}`, from: parent, to: id, weight: null }),
            board({ type: 'highlightCell', cells: queens(), style: 'path' }),
            tree({ type: 'highlightNode', ids: [...ids], style: 'path' }),
          );

        if (solve(row + 1)) return true;

        cols.pop();
        ids.pop();
        backtracks++;
        t.line(7)
          .say(
            `Nothing below row ${String(row)} works with a queen on column ${String(col)}, so ` +
              'she was wrong. Lift her off and try the next open column. The node stays in the ' +
              'tree: it is a part of the search that has been ruled out, not a part undone.',
          )
          .panels(
            board({ type: 'setCell', row, col, value: null }),
            board({ type: 'highlightCell', cells: queens(), style: 'path' }),
            board({ type: 'highlightCell', cells: [[row, col]], style: 'error' }),
            tree({ type: 'visit', id }),
            tree({ type: 'highlightNode', ids: [...ids], style: 'path' }),
          );
      }

      t.line(9)
        .say(
          (free.length === 0
            ? `Row ${String(row)} has no open column at all. `
            : `Every open column in row ${String(row)} has been tried and every one failed. `) +
            (row === 0
              ? 'And row 0 has nothing above it to blame, so the search is out of ideas.'
              : 'So the queen placed in the row above cannot be right either: hand the failure ' +
                'back up to her, and let her move instead.'),
        )
        .note('dead end');
      return false;
    };

    const solved = solve(0);
    const nodes = placed + 1;

    if (solved) {
      t.line(2)
        .say(
          `Solved: columns ${cols.join(', ')} for rows 0 to ${String(n - 1)}. The tree holds ` +
            `${plural(nodes, 'node')} — ${plural(placed, 'queen')} placed, of which ` +
            `${plural(backtracks, 'was', 'were')} lifted off again — against the ` +
            `${String(n ** n)} arrangements a blind search would have to check. Rejecting a ` +
            'queen throws away every arrangement below her in one go, which is the whole saving.',
        )
        .panels(
          board({ type: 'highlightCell', cells: [], style: 'muted' }),
          board({ type: 'highlightCell', cells: [], style: 'error' }),
          board({ type: 'highlightCell', cells: [], style: 'path' }),
          board({ type: 'highlightCell', cells: queens(), style: 'found' }),
          tree({ type: 'highlightNode', ids: [], style: 'path' }),
          tree({ type: 'highlightNode', ids: [...ids], style: 'found' }),
        );
      t.auxiliary('result', 'map', {
        solved: true,
        columns: cols.join(','),
        placed,
        'taken back': backtracks,
      });
      return t.finish();
    }

    t.line(9)
      .say(
        `Every column of row 0 has been tried and all of them failed, so ${String(n)} queens ` +
          'cannot be arranged on this board at all. That is a proof rather than a failure to ' +
          `find one: the tree's ${plural(nodes, 'node')} between them cover every arrangement.`,
      )
      .panels(
        board({ type: 'highlightCell', cells: [], style: 'muted' }),
        board({ type: 'highlightCell', cells: [], style: 'path' }),
        tree({ type: 'highlightNode', ids: [], style: 'path' }),
      );
    t.auxiliary('result', 'map', {
      solved: false,
      columns: '—',
      placed,
      'taken back': backtracks,
    });
    return t.finish();
  },
});
