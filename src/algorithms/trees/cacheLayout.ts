import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import type { CellRef, CellValue } from '@/engine/trace';
import { GridTracer } from '@/engine/tracer';
import {
  blockOf,
  generateLayout,
  keyAt,
  keyOf,
  layoutFor,
  layoutSchema,
  LAYOUTS,
  NODES,
  searchPath,
  type LayoutInput,
} from './layoutInput';

const source = `function blocksTouched(layout: number[], path: number[], B: number): number {
  const where = new Map<number, number>();
  layout.forEach((node, slot) => where.set(node, slot));
  const blocks = new Set<number>();
  for (const node of path) {
    const slot = where.get(node);
    blocks.add(Math.floor(slot / B));
  }
  return blocks.size;
}
`;

export const cacheLayout = defineAlgorithm({
  id: 'cache-oblivious-layout',
  name: 'Cache-oblivious layout',
  category: 'tree',
  structure: 'grid',
  complexity: {
    time: { best: 'O(log_B n)', average: 'O(log_B n)', worst: 'O(log_B n)' },
    space: 'O(n)',
  },
  tags: ['memory', 'locality', 'van-emde-boas-layout', 'conceptual'],
  source: { ts: source },
  inputSchema: layoutSchema,
  generateInput: (seed) => generateLayout(seed),
  run(input: LayoutInput) {
    const key = keyOf(input);
    const block = blockOf(input);
    const path = searchPath(key);
    // The same fifteen-node search tree written into an array three ways. Nothing about the tree
    // changes; only which slot each node lands in, and therefore which blocks a search fetches.
    const t = GridTracer.fromCells(
      LAYOUTS.map((name) => layoutFor(name).map((node): CellValue => keyAt(node))),
      {
        rowLabels: [...LAYOUTS],
        colLabels: Array.from({ length: NODES }, (_, i) => String(i)),
      },
    );

    t.line(3)
      .say(
        `One search tree, three orders in memory: level by level, in order, and van Emde Boas — ` +
          `top half of the tree first, then each bottom subtree, recursively. ` +
          `Looking for ${String(key)} walks ${path.map((n) => String(keyAt(n))).join(' → ')} ` +
          `whichever order is used; only the slots differ.`,
      )
      .note('setup');

    const results: number[] = [];
    for (let row = 0; row < LAYOUTS.length; row++) {
      const name = LAYOUTS[row] ?? 'BFS';
      const layout = layoutFor(name);
      const fetched: CellRef[] = [];
      const read: CellRef[] = [];
      const seen = new Set<number>();
      // One phase per layout: the same path walked three times, once per order in memory. One
      // note per row and not two: `phaseTicks` counts notes before it collapses repeated labels,
      // so a row that both opened and closed with its own name would spend six of the eight
      // labels an axis can hold on three rows and leave no room for a fourth layout. The note
      // trails the step that wipes the row above's marks rather than riding it, because the tick
      // lands on the note's own step and a note changes nothing: a note that led would point at
      // a step still showing the row above.
      t.line(4)
        .say(`${name} order: walk the same path and count the blocks it has to fetch.`)
        .clear();
      t.phase(name);
      for (const node of path) {
        const slot = layout.indexOf(node);
        const which = Math.floor(slot / block);
        const fresh = !seen.has(which);
        seen.add(which);
        for (let c = which * block; c < Math.min(NODES, (which + 1) * block); c++) {
          fetched.push([row, c]);
        }
        read.push([row, slot]);
        t.line(7)
          .say(
            `${name}: ${String(keyAt(node))} sits in slot ${String(slot)}, which is block ` +
              `${String(which)}. ` +
              (fresh ? 'That block has to be fetched.' : 'That block is already here.'),
          )
          .highlightCell([...fetched], 'muted');
        t.highlightCell([...read], 'found');
      }
      results.push(seen.size);
      // This row's read cells, re-sent unchanged. The closing sentence needs a step to ride, and
      // it is not a second phase: the picture the reader is already looking at is the one being
      // counted, so the step leaves it alone.
      t.line(9)
        .say(
          `${name} fetched ${plural(seen.size, 'block')} to read ${plural(path.length, 'node')}.`,
        )
        .highlightCell([...read], 'found');
    }

    t.highlightCell([], 'muted');
    t.highlightCell([], 'found');
    const [bfs = 0, dfs = 0, veb = 0] = results;
    t.line(9)
      .say(
        `Blocks fetched: ${String(bfs)} level by level, ${String(dfs)} in order, ` +
          `${String(veb)} van Emde Boas. The last of those never names the block size, and beats ` +
          `the others at every block size at once — its cost is O(log_B n) against O(log n). ` +
          `At fifteen nodes that is a difference of one block; the point is that it holds as the ` +
          `tree grows, and without the layout being told what B is.`,
      )
      .pathCell(
        LAYOUTS.flatMap((name, row) =>
          path.map((node) => [row, layoutFor(name).indexOf(node)] as CellRef),
        ),
      );
    t.auxiliary('blocks', 'map', { BFS: bfs, DFS: dfs, vEB: veb, B: block });
    return t.finish();
  },
});
