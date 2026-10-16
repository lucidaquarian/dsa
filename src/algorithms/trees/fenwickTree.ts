import { plural } from '@/engine/describe';
import { createArraySnapshot } from '@/engine/reducers/array';
import { applyGraphEvent, createGraphSnapshot, type GraphSpec } from '@/engine/reducers/graph';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { EventMap, GraphSnapshot, PanelEvent } from '@/engine/trace';
import {
  clampOneBased,
  fenwickSchema,
  generateFenwickInput,
  type FenwickInput,
} from './segmentInput';

const source = `function build(a: number[], n: number): number[] {
  const tree = [0, ...a];                    // 1-based; tree[0] is never used
  for (let i = 1; i <= n; i++) {
    const j = i + (i & -i);                  // the next cell that also covers i
    if (j <= n) tree[j] += tree[i];
  }
  return tree;
}

function add(i: number, delta: number, n: number): void {
  for (; i <= n; i += i & -i) tree[i] += delta;    // every cell whose block holds i
}

function prefix(i: number): number {
  let sum = 0;
  for (; i > 0; i -= i & -i) sum += tree[i];       // disjoint blocks, right to left
  return sum;
}
`;

const ARRAY_PANEL = 'tree';
const GRAPH_PANEL = 'ranges';
const nodeId = (i: number) => `f${i}`;

/** The block index `i` is responsible for: the `i & -i` values ending at `i`, counting from one. */
function blockOf(i: number): [number, number] {
  return [i - (i & -i) + 1, i];
}

function blockLabel(i: number): string {
  const [lo, hi] = blockOf(i);
  return lo === hi ? `${hi}` : `${lo}–${hi}`;
}

/**
 * The implicit tree: index `i` hands its block up to `i + (i & -i)`, so the arrows are exactly
 * the path an update walks. Odd indices sit at the bottom, and each trailing zero lifts a node
 * one level, which is why the picture is a tree of depth log n and not a list.
 */
function rangeGraph(n: number): GraphSnapshot {
  const levelOf = (i: number) => Math.log2(i & -i);
  const depth = Math.max(1, Math.floor(Math.log2(n)));
  const spec: GraphSpec = {
    directed: true,
    weighted: false,
    // The array panel draws n + 1 slots (index 0 is the unused one), so a node sits directly
    // over the cell it stands for only at (i + 0.5) / (n + 1).
    nodes: Array.from({ length: n }, (_, k) => {
      const i = k + 1;
      return {
        id: nodeId(i),
        label: `${i}`,
        pos: { x: (i + 0.5) / (n + 1), y: 0.85 - (levelOf(i) / depth) * 0.7 },
      };
    }),
    edges: Array.from({ length: n }, (_, k) => k + 1)
      .filter((i) => i + (i & -i) <= n)
      .map((i) => ({ from: nodeId(i), to: nodeId(i + (i & -i)) })),
  };
  let g = createGraphSnapshot(spec);
  for (let i = 1; i <= n; i++) {
    g = applyGraphEvent(g, { type: 'setNodeMeta', id: nodeId(i), key: 'r', value: blockLabel(i) });
  }
  return g;
}

export const fenwickTree = defineAlgorithm({
  id: 'fenwick-tree',
  name: 'Fenwick tree',
  category: 'tree',
  structure: 'composite',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(n)',
  },
  tags: ['prefix sum', 'bit trick', 'range query'],
  source: { ts: source },
  inputSchema: fenwickSchema,
  generateInput: (seed) => generateFenwickInput(seed),
  run(input: FenwickInput) {
    const values = input.values.slice();
    const n = values.length;
    if (n === 0) {
      const empty = CompositeTracer.of([
        {
          name: ARRAY_PANEL,
          kind: 'array',
          title: 'Fenwick array',
          state: createArraySnapshot([]),
        },
      ]);
      empty.line(2).say('There are no values, so there is nothing to index.').note('empty');
      return empty.finish();
    }

    const t = CompositeTracer.of(
      [
        {
          name: GRAPH_PANEL,
          kind: 'graph',
          title: 'Implicit tree: the block each index covers',
          state: rangeGraph(n),
        },
        {
          name: ARRAY_PANEL,
          kind: 'array',
          title: 'The array itself (index 0 unused)',
          state: createArraySnapshot([0, ...values]),
        },
      ],
      { direction: 'column', weights: [3, 2] },
    );
    const arr = (event: EventMap['array']): PanelEvent => ({
      name: ARRAY_PANEL,
      kind: 'array',
      event,
    });
    const gph = (event: EventMap['graph']): PanelEvent => ({
      name: GRAPH_PANEL,
      kind: 'graph',
      event,
    });
    const cell = (i: number) => {
      const el = t.panel(ARRAY_PANEL, 'array').elements[i];
      if (!el) throw new RangeError(`Fenwick index ${i} out of bounds`);
      return el.value;
    };
    /** A pointer past the last cell is not an index the array can hold, so it is dropped. */
    const mark = (i: number) => (i >= 1 && i <= n ? i : null);

    // ---- build ----------------------------------------------------------------
    // Three stages, and the two notes name the boundaries into the second and the third. The
    // build is not one of the labels, and it is the unlabelled majority of the run: it reaches
    // 52% of the track at its shortest and 78% at its longest across the schema, so both ticks
    // sit in the back half of the axis and nothing at all is named to the left of them. That is
    // the page's shape rather than a gap to be filled — the build is one forward pass over the
    // cells, carrying each up a level, and there is no turn in it to name.
    //
    // Each note trails the step that sets its phase's picture rather than riding it, because
    // `phaseTicks` puts its tick on the note's own step and a note changes nothing: a note that
    // led would mark the step before, still showing the phase above it.
    t.line(2)
      .say(
        `Two pictures of the same thing. Below is one flat array of ${plural(n + 1, 'cell')}, counted from one so the bit arithmetic works; above is the tree that array secretly is. Cell i does not store value i — it stores the sum of a block of i & -i values ending at i, which is the label beside each node.`,
      )
      .panels(arr({ type: 'highlight', indices: [0], style: 'muted' }));

    const settled: number[] = [];
    const arrows: string[] = [];
    for (let i = 1; i <= n; i++) {
      const lsb = i & -i;
      const j = i + lsb;
      settled.push(i);
      t.line(4)
        .say(
          `Cell ${i} now holds the whole of block ${blockLabel(i)}: ${cell(i)}. The lowest set bit of ${i} is ${lsb}, so the next cell that also covers index ${i} is ${i} + ${lsb} = ${j}.`,
        )
        .panels(
          arr({ type: 'pointer', name: 'i', index: i }),
          arr({ type: 'highlight', indices: [...settled], style: 'visited' }),
          gph({ type: 'highlightNode', ids: settled.map(nodeId), style: 'visited' }),
        );
      if (j <= n) {
        const edge = `e${arrows.length}`;
        arrows.push(edge);
        t.line(5)
          .say(
            `So push ${cell(i)} up into cell ${j}: ${cell(j)} + ${cell(i)} = ${cell(j) + cell(i)}.`,
          )
          .panels(
            arr({ type: 'set', index: j, value: cell(j) + cell(i) }),
            arr({ type: 'highlight', indices: [j], style: 'compare' }),
            gph({ type: 'highlightEdge', ids: [...arrows], style: 'path' }),
          );
      } else {
        t.line(3)
          .say(
            `${i} + ${lsb} = ${j} is past the end, so nothing above cell ${i} covers index ${i}. It is a root of the picture.`,
          )
          .panels(gph({ type: 'highlightNode', ids: [nodeId(i)], style: 'found' }));
      }
    }
    t.line(7)
      .say(
        `The array is now a Fenwick tree, after one pass in which each cell was carried up exactly one level. Nothing was allocated and nothing moved: the tree above is drawn entirely from the index arithmetic, which is the whole appeal.`,
      )
      .panels(
        arr({ type: 'clear' }),
        gph({ type: 'clear' }),
        arr({ type: 'highlight', indices: [0], style: 'muted' }),
      );

    // ---- point update ---------------------------------------------------------
    const target = clampOneBased(input.updateIndex, n);
    const delta = Number.isFinite(input.delta) ? Math.trunc(input.delta) : 1;
    const climbed: number[] = [];
    t.line(10)
      .say(
        `Add ${delta} at index ${target}. Every cell whose block contains ${target} is now wrong, and those are exactly the cells reached by repeatedly adding the lowest set bit.`,
      )
      .panels(
        arr({ type: 'pointer', name: 'i', index: target }),
        gph({ type: 'pointer', name: 'i', id: nodeId(target) }),
      );
    t.phase('update');
    for (let i = target; i <= n; i += i & -i) {
      const lsb = i & -i;
      climbed.push(i);
      t.line(11)
        .say(
          `Cell ${i} covers block ${blockLabel(i)}, which contains index ${target}, so it owes ${delta}: ${cell(i)} becomes ${cell(i) + delta}. Then i += i & −i sends it to ${i} + ${lsb} = ${i + lsb}.`,
        )
        .panels(
          arr({ type: 'set', index: i, value: cell(i) + delta }),
          arr({ type: 'highlight', indices: [...climbed], style: 'path' }),
          arr({ type: 'pointer', name: 'i', index: mark(i + lsb) }),
          gph({ type: 'highlightNode', ids: climbed.map(nodeId), style: 'path' }),
          gph({ type: 'pointer', name: 'i', id: i + lsb <= n ? nodeId(i + lsb) : null }),
        );
    }
    values[target - 1] = (values[target - 1] ?? 0) + delta;
    t.auxiliary('update', 'map', {
      index: target,
      added: delta,
      'cells rewritten': climbed.join(' → '),
      'cells left alone': n - climbed.length,
    });
    t.line(11)
      .say(
        `i has walked off the end, so the update is done: ${plural(climbed.length, 'cell')} out of ${n} rewritten. Adding the lowest set bit always clears at least one bit position on the way, so the walk can only take log n steps.`,
      )
      .panels(arr({ type: 'clear' }), arr({ type: 'highlight', indices: [0], style: 'muted' }));

    // ---- prefix query ---------------------------------------------------------
    const wanted = clampOneBased(input.prefixTo, n);
    const taken: number[] = [];
    let sum = 0;
    t.line(15)
      .say(
        `Now the prefix sum of the first ${plural(wanted, 'value')}. Start at ${wanted} and walk the other way: subtracting the lowest set bit steps back over exactly the block just counted, so the blocks tile the prefix with no gap and no overlap.`,
      )
      .panels(
        gph({ type: 'clear' }),
        arr({ type: 'pointer', name: 'i', index: wanted }),
        gph({ type: 'pointer', name: 'i', id: nodeId(wanted) }),
      );
    t.phase('prefix');
    for (let i = wanted; i > 0; i -= i & -i) {
      const lsb = i & -i;
      const [lo, hi] = blockOf(i);
      taken.push(i);
      sum += cell(i);
      t.line(16)
        .say(
          `Take cell ${i}: it is the sum of block ${blockLabel(i)}, which is ${cell(i)}. Running total ${sum}. Then i −= i & −i gives ${i} − ${lsb} = ${i - lsb}, landing just below the block that was counted.`,
        )
        .panels(
          arr({ type: 'range', name: blockLabel(i), from: lo, to: hi }),
          arr({ type: 'highlight', indices: [...taken], style: 'found' }),
          arr({ type: 'pointer', name: 'i', index: i - lsb }),
          gph({ type: 'highlightNode', ids: taken.map(nodeId), style: 'found' }),
          gph({ type: 'pointer', name: 'i', id: i - lsb >= 1 ? nodeId(i - lsb) : null }),
        );
    }
    t.auxiliary('prefix', 'map', {
      'prefix of': wanted,
      'blocks added': taken.map((i) => blockLabel(i)).join(' + '),
      answer: sum,
      'cells read': taken.length,
    });
    t.line(17)
      .say(
        `i has reached 0, so the walk stops: the sum of the first ${plural(wanted, 'value')} is ${sum}, read from ${plural(taken.length, 'cell')} rather than ${wanted}. That count is the number of set bits in ${wanted}, which is why a Fenwick tree is a binary counter with sums bolted on.`,
      )
      .panels(arr({ type: 'highlight', indices: [...taken], style: 'found' }));
    return t.finish();
  },
});
