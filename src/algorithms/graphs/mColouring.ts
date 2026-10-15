import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import {
  adjacencyOf,
  COLOUR_STYLES,
  generateMColourInput,
  mColourSchema,
  type ColourInput,
} from './colourInput';

const source = `function colourable(graph: Graph, m: number): boolean {
  const colour = new Map<Node, number>();
  const nodes = graph.nodes;
  const ok = (u: Node, c: number) =>
    graph.neighbors(u).every((v) => colour.get(v) !== c);
  const place = (i: number): boolean => {
    if (i === nodes.length) return true;
    for (let c = 0; c < m; c++) {
      if (!ok(nodes[i], c)) continue;
      colour.set(nodes[i], c);
      if (place(i + 1)) return true;
      colour.delete(nodes[i]);
    }
    return false;
  };
  return place(0);
}
`;

export const mColouring = defineAlgorithm({
  id: 'm-colouring',
  name: 'Backtracking m-colouring',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V + E)', average: 'O(mᵛ)', worst: 'O(mᵛ)' },
    space: 'O(V)',
  },
  tags: ['colouring', 'backtracking', 'np-complete'],
  source: { ts: source },
  inputSchema: mColourSchema,
  generateInput: (seed) => generateMColourInput(seed),
  run(input: ColourInput) {
    const spec = { ...input.graph, directed: false };
    const t = GraphTracer.fromSpec(spec);
    const adjacency = adjacencyOf(spec);
    const m = Math.max(1, Math.min(COLOUR_STYLES.length, Math.round(input.colours)));
    const ids = t.ids();
    const colour = new Map<string, number>();
    let tries = 0;
    let undone = 0;
    /**
     * The budget counts emitted events, not placements: one placement emits several, and it is
     * the length of the trace that has to stay watchable. Nodes with no edges to constrain them
     * multiply the search by m each, so a graph well inside the declared size can still need
     * thousands of placements to prove that no colouring exists — K5 with two loose nodes among
     * it needs about five thousand, which used to run past the engine's 20,000-event ceiling
     * and leave the reader an error instead of an animation. Past the budget the search runs
     * on unrecorded rather than stopping, so the answer is still the search's own and only the
     * tail of the walk is missing from the film. The sibling exhaustive search in this category
     * (hamiltonian-path) has the same budget for the same reason.
     */
    const LIMIT = 1200;
    const recording = () => t.eventCount < LIMIT;

    const paint = (current: string | null) => {
      COLOUR_STYLES.forEach((style, c) => {
        t.highlightNode(
          [...colour].filter(([, taken]) => taken === c).map(([id]) => id),
          style,
        );
      });
      t.highlightNode(current === null ? [] : [current], 'compare');
    };
    const report = () => {
      t.auxiliary('search', 'map', {
        colours: m,
        'placements tried': tries,
        'taken back': undone,
        placed: colour.size,
      });
    };
    report();

    t.line(2)
      .say(
        `Can this graph be coloured with ${plural(m, 'colour')}? Try the nodes in order, and ` +
          `undo a choice as soon as it leads nowhere.`,
      )
      .note('start');

    const conflicts = (id: string, c: number): string[] =>
      (adjacency.get(id) ?? []).filter((one) => colour.get(one) === c);

    const place = (i: number): boolean => {
      const id = ids[i];
      if (id === undefined) {
        if (recording()) {
          t.line(7)
            .say(
              `Every node has a colour and no edge joins two of the same. ${plural(m, 'colour')} was enough.`,
            )
            .note('solved');
        }
        return true;
      }
      // How many colours were tried here, which survives the undo. When no colouring exists every
      // choice is taken back, and without this the drawing would end exactly as it started,
      // saying nothing about how much of the search tree was walked to prove it. Visited is not
      // used for this: it paints a node the same purple as colour 1.
      let triedHere = 0;
      if (recording()) {
        t.line(6)
          .say(`At ${t.label(id)}, the ${String(i + 1)} of ${String(ids.length)} to colour.`)
          .setNodeMeta(id, 'tried', triedHere);
        t.pointer('u', id);
        paint(id);
      }

      for (let c = 0; c < m; c++) {
        tries++;
        triedHere++;
        const clash = conflicts(id, c);
        if (clash.length > 0) {
          if (recording()) {
            t.setNodeMeta(id, 'tried', triedHere);
            t.line(9)
              .say(
                `Colour ${String(c)} is out: ${clash
                  .map((one) => t.label(one))
                  .join(', ')} already ${clash.length === 1 ? 'has' : 'have'} it.`,
              )
              .highlightEdge(
                clash.flatMap((one) => {
                  const edge = t.edgeBetween(id, one);
                  return edge === null ? [] : [edge];
                }),
                'error',
              );
            report();
          }
          continue;
        }
        colour.set(id, c);
        if (recording()) {
          t.setNodeMeta(id, 'tried', triedHere);
          t.setNodeMeta(id, 'c', c);
          t.line(10)
            .say(
              `Colour ${String(c)} fits ${t.label(id)} so far. Move on and see whether it holds.`,
            )
            .highlightEdge([], 'error');
          paint(id);
          report();
        }

        if (place(i + 1)) return true;

        colour.delete(id);
        undone++;
        if (recording()) {
          t.setNodeMeta(id, 'c', null);
          t.line(12)
            .say(
              `Nothing worked below ${t.label(id)} with colour ${String(c)}, so take it back` +
                // The loop condition is `c < m`, so colour c + 1 is attempted only while it
                // exists. On the undo of the last colour the loop ends instead, and the next
                // thing the reader sees is the dead end below.
                (c + 1 < m
                  ? ` and try colour ${String(c + 1)}.`
                  : `. There is no colour ${String(c + 1)} to try.`) +
                ` This is the step that makes it a search rather than a rule.`,
            )
            .pointer('u', id);
          paint(id);
          report();
        }
      }

      if (recording()) {
        t.line(14)
          .say(`Every colour is blocked at ${t.label(id)}. Report failure to whoever called.`)
          .note('dead-end');
        report();
      }
      return false;
    };

    const found = place(0);
    const stopped = !recording();
    // The tail of the search was not recorded, so the labels the animation left on the nodes
    // are from wherever it got to. Set them once from the answer instead, so the closing frame
    // does not show a colour on a node the search ended up taking it back from.
    if (stopped) {
      for (const id of ids) {
        t.setNodeMeta(id, 'c', colour.get(id) ?? null);
        t.setNodeMeta(id, 'tried', null);
      }
    }
    t.pointer('u', null);
    t.highlightEdge([], 'error');
    paint(null);
    t.line(16)
      .say(
        found
          ? `Coloured with ${plural(m, 'colour')} after ${plural(tries, 'placement')} tried and ` +
              `${plural(undone, 'choice')} taken back.` +
              (stopped
                ? ' The walk was too long to animate all the way, so the last stretch of it is' +
                  ' not drawn — the colouring shown is the one the search settled on.'
                : '') +
              ` Finding the smallest such m is NP-hard; answering it for one fixed m is what ` +
              `this search does.`
          : stopped
            ? `No colouring exists with ${plural(m, 'colour')} — but the search needed ` +
              `${plural(tries, 'placement')} to prove it, and the animation stops partway ` +
              `through rather than run on unwatchably. That is a statement about every one of ` +
              `the mᵛ assignments, and a node with no edges to constrain it multiplies them by ` +
              `${String(m)} on its own: O(mᵛ) from the inside. A smaller or more constrained ` +
              `graph is watchable all the way through.`
            : `No colouring exists with ${plural(m, 'colour')}. That is a statement about every ` +
              `assignment, which is why the search had to exhaust ${plural(
                tries,
                'placement',
              )} rather than stop at one failure.`,
      )
      .note('done');
    report();
    return t.finish();
  },
});
