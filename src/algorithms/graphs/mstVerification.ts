import { plural } from '@/engine/describe';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import { dfsTree, kruskalTree, specEdges, totalWeight, treePath } from './mstExtra';
import { edgeLabel } from './mstShared';

const source = `function verifyMst(g: Graph, tree: Tree): Edge[] {
  const bad: Edge[] = [];
  for (const f of g.edges) {
    if (tree.has(f)) continue;
    const path = treePath(tree, f.from, f.to);
    let heaviest = path[0];
    for (const e of path) if (e.weight > heaviest.weight) heaviest = e;
    if (f.weight < heaviest.weight) bad.push(f);
  }
  return bad;
}
`;

const OPTS = { kinds: ['connected'] as const, presets: ['classic-7'], weighted: true };

export const DEPTH_FIRST = 'Depth-first tree';
export const KRUSKAL = 'Kruskal tree';

export interface VerifyInput extends GraphInput {
  /**
   * A string, not a boolean: a select field's value is one of its option strings and the input
   * panel matches on identity.
   */
  tree: string;
}

const schema: InputSchema = {
  fields: [
    ...graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true }).fields,
    {
      kind: 'select',
      key: 'tree',
      label: 'Spanning tree to check',
      options: [DEPTH_FIRST, KRUSKAL],
      default: DEPTH_FIRST,
    },
  ],
};

export const mstVerification = defineAlgorithm({
  id: 'mst-verification',
  name: 'MST verification',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(VE)', average: 'O(VE)', worst: 'O(VE)' },
    space: 'O(V + E)',
  },
  tags: ['mst', 'cycle-property', 'checking', 'witness'],
  source: { ts: source },
  inputSchema: schema,
  generateInput: (seed): VerifyInput => {
    // The page loads at a random seed and its subject is a tree that fails the check, so a draw
    // whose depth-first tree happens to be minimum already is redrawn. The step keeps the seed
    // on the same generator kind, since generateGraphInput picks that by seed alone.
    const kinds = { kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true };
    const step = OPTS.kinds.length + OPTS.presets.length;
    for (let bump = 0; bump < 24; bump++) {
      const drawn = generateGraphInput(seed + bump * step, kinds);
      const spec = { ...drawn.graph, weighted: true, directed: false };
      if (totalWeight(spec, dfsTree(spec)) > totalWeight(spec, kruskalTree(spec))) {
        return { ...drawn, tree: DEPTH_FIRST };
      }
    }
    return { ...generateGraphInput(seed, kinds), tree: DEPTH_FIRST };
  },
  run(input: VerifyInput) {
    const spec = { ...input.graph, weighted: true, directed: false };
    const t = GraphTracer.fromSpec(spec);
    const edges = specEdges(spec);
    const useKruskal = input.tree === KRUSKAL;
    const tree = useKruskal ? kruskalTree(spec) : dfsTree(spec);
    const inTree = new Set(tree);
    const weight = totalWeight(spec, tree);
    const spare = edges.filter((e) => !inTree.has(e.id));

    t.line(2)
      .say(
        `A spanning tree built ${useKruskal ? 'by Kruskal' : 'by depth-first search'}, ` +
          `weighing ${String(weight)}. Is it a minimum one? Nothing here rebuilds it to find out.`,
      )
      .highlightEdge([...tree], 'path');
    if (spare.length === 0) {
      t.line(10)
        .say('Every edge is in the tree, so there is nothing left out to compare against.')
        .note('none');
      return t.finish();
    }
    t.line(3)
      .say(
        `The test is one cycle per left-out edge: ${plural(spare.length, 'edge')} to check. ` +
          `Adding one closes exactly one cycle, and no edge on that cycle may be heavier than it.`,
      )
      .auxiliary('check', 'map', { weight, cycles: spare.length, witnesses: 0 });

    const witnesses: { add: string; drop: string; saving: number }[] = [];
    // One cycle per left-out edge, and each is a self-contained test: the cycles are the phases.
    let cycles = 0;
    for (const f of spare) {
      const path = treePath(spec, tree, f.from, f.to);
      if (!path) continue;
      cycles += 1;
      t.line(5)
        .say(
          `${edgeLabel(t, f.id)} closes the cycle through ` +
            `${path.nodes.map((id) => t.label(id)).join(' – ')}.`,
        )
        .highlightEdge([...tree], 'path');
      t.line(5)
        .say(
          `Cycle ${String(cycles)}: a self-contained test. Whatever it finds says nothing ` +
            `about the other left-out edges, which are checked the same way in turn.`,
        )
        .phase(`cycle ${String(cycles)}`);
      t.highlightEdge(path.edges, 'active');
      t.highlightEdge([f.id], 'compare');
      t.highlightNode(path.nodes, 'visited');
      const heavy = path.heaviest;
      if (f.weight < heavy.weight) {
        witnesses.push({ add: f.id, drop: heavy.id, saving: heavy.weight - f.weight });
        t.line(8)
          .say(
            `The heaviest tree edge on that cycle is ${edgeLabel(t, heavy.id)}, dearer than ` +
              `${edgeLabel(t, f.id)}. Swapping them saves ${String(heavy.weight - f.weight)}, ` +
              `so this tree is not minimum — and that pair is the proof.`,
          )
          .highlightEdge([heavy.id], 'error');
      } else {
        t.line(7)
          .say(
            `The heaviest tree edge on that cycle is ${edgeLabel(t, heavy.id)}, no dearer than ` +
              `${edgeLabel(t, f.id)}, which therefore is itself a heaviest edge of the cycle. ` +
              `Nothing to gain by swapping it in.`,
          )
          .highlightEdge([heavy.id], 'swap');
      }
    }

    t.highlightEdge([], 'active');
    t.highlightEdge([], 'compare');
    t.highlightEdge([], 'swap');
    t.highlightEdge([], 'error');
    t.highlightNode([], 'visited');
    const best = witnesses.reduce((acc, w) => (w.saving > acc.saving ? w : acc), {
      add: '',
      drop: '',
      saving: 0,
    });
    if (witnesses.length === 0) {
      t.line(10)
        .say(
          `Every left-out edge is at least as heavy as every tree edge on the cycle it ` +
            `closes. By the cycle property no single swap improves the tree, and for spanning ` +
            `trees that is enough: this one weighs ${String(weight)} and is minimum.`,
        )
        .highlightEdge([...tree], 'found');
    } else {
      t.line(10)
        .say(
          `${plural(witnesses.length, 'edge')} ${witnesses.length === 1 ? 'disproves' : 'disprove'} it. The best swap puts ` +
            `${edgeLabel(t, best.add)} in for ${edgeLabel(t, best.drop)}, taking the weight from ` +
            `${String(weight)} to ${String(weight - best.saving)}.`,
        )
        .highlightEdge([...tree.filter((id) => id !== best.drop), best.add], 'found');
      t.highlightEdge([best.drop], 'error');
    }
    t.auxiliary('check', 'map', {
      weight,
      cycles: spare.length,
      witnesses: witnesses.length,
    });
    return t.finish();
  },
});
