import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { focusOf, generateNpInput, npSchema, PROBLEMS, REDUCTIONS, type NpInput } from './npInput';

const source = `function isNpComplete(problem: Problem): boolean {
  if (!inNp(problem)) return false;             // a guess must be checkable fast
  for (const known of npCompleteSoFar) {
    if (reducesTo(known, problem)) return true; // a known-hard problem maps into it
  }
  return false;
}
`;

const named = (id: string): string => PROBLEMS.find((p) => p.id === id)?.name ?? id;

export const npCompleteness = defineAlgorithm({
  id: 'np-completeness',
  name: 'P, NP, and what a reduction buys',
  category: 'complexity',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' },
    space: 'O(V)',
  },
  tags: ['p-vs-np', 'np-complete', 'reduction', 'cook-levin', 'karp'],
  source: { ts: source },
  inputSchema: npSchema,
  generateInput: (seed) => generateNpInput(seed),
  run(input: NpInput) {
    const focus = focusOf(input);
    const t = GraphTracer.fromSpec({
      directed: true,
      weighted: false,
      nodes: PROBLEMS.map((p) => ({ id: p.id, label: p.label, pos: p.pos })),
      edges: REDUCTIONS.map((r) => ({ from: r.from, to: r.to })),
    });
    const edgeId = (from: string, to: string): string => {
      const i = REDUCTIONS.findIndex((r) => r.from === from && r.to === to);
      return `e${String(i)}`;
    };

    const hard: string[] = [];
    const used: string[] = [];
    const report = () => {
      t.auxiliary('so far', 'map', {
        'NP-complete': hard.length,
        reductions: used.length,
        'in P': PROBLEMS.filter((p) => p.easy).length,
      });
    };

    for (const p of PROBLEMS) t.setNodeMeta(p.id, 'c', p.easy ? 'P' : '?');
    t.line(2)
      .say(
        `Every problem drawn here is in NP: given a guess — an assignment, a tour, a subset — ` +
          `you can check it in polynomial time. Whether any of them can be *solved* that fast is ` +
          `the open question. What is known is how they are tied together.`,
      )
      .highlightNode(
        PROBLEMS.map((p) => p.id),
        'muted',
      );
    report();

    hard.push('sat');
    t.line(3)
      .say(
        `Cook and Levin proved the first one from scratch: every problem in NP can be rewritten ` +
          `as a satisfiability question, because a polynomial-time checker is itself a circuit ` +
          `and a circuit is a formula. SAT is therefore at least as hard as anything in NP.`,
      )
      .highlightNode(['sat'], 'found');
    t.setNodeMeta('sat', 'c', 'NPC');
    report();

    // Breadth first from SAT, so each step adds one problem for one stated reason.
    for (;;) {
      const step = REDUCTIONS.find((r) => hard.includes(r.from) && !hard.includes(r.to));
      if (!step) break;
      used.push(`${step.from}>${step.to}`);
      hard.push(step.to);
      t.line(4)
        .say(
          `${named(step.from)} reduces to ${named(step.to)}: ${step.gadget}. The map runs in ` +
            `polynomial time and preserves the answer, so a fast solver for ` +
            `${named(step.to)} would give a fast solver for ${named(step.from)} — and ` +
            `therefore for every problem in NP. That makes ${named(step.to)} NP-complete too.`,
        )
        .highlightEdge(
          used.map((u) => edgeId(u.split('>')[0] ?? '', u.split('>')[1] ?? '')),
          'path',
        );
      t.visit(step.to);
      t.setNodeMeta(step.to, 'c', 'NPC');
      // The whole group is re-emitted every step: a highlight replaces its style's group, so
      // naming only the newest problem would rub the earlier ones out.
      t.highlightNode([...hard], 'found');
      report();
    }

    const easy = PROBLEMS.filter((p) => p.easy);
    t.line(6)
      .say(
        `${plural(easy.length, 'problem')} at the bottom have no arrow into them, and the ` +
          `direction of the missing arrow is the point. Two literals per clause instead of ` +
          `three, two colours instead of three: both fall into P, solvable outright. Mapping ` +
          `them upwards is easy and proves nothing — they are in NP, so Cook and Levin already ` +
          `rewrite them as satisfiability, and by hand a clause (a ∨ b) becomes ` +
          `(a ∨ b ∨ z) ∧ (a ∨ b ∨ ¬z) with the answer unchanged. What nobody has found is a ` +
          `reduction the other way, from an NP-complete problem into ${named('2sat')} or ` +
          `${named('2col')}, and that is exactly what it would take to collapse the two classes ` +
          `into one.`,
      )
      .highlightNode(
        easy.map((p) => p.id),
        'compare',
      );
    report();

    t.line(1)
      .say(
        `${plural(hard.length, 'problem')} shown NP-complete from ` +
          `${plural(used.length, 'reduction')} and one theorem. They stand or fall together: a ` +
          `polynomial algorithm for any one of them would give one for all of them, and prove ` +
          `P = NP. That is why the focus of this page — ${named(focus.from)} to ` +
          `${named(focus.to)}, where ${focus.gadget} — is worth reading closely. It is not a ` +
          `trick for one problem; it is the currency the whole class is traded in.`,
      )
      .highlightEdge([edgeId(focus.from, focus.to)], 'swap');
    report();
    return t.finish();
  },
});
