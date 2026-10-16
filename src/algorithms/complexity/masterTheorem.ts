import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import {
  criticalLabel,
  generateRecurrenceInput,
  recurrenceOf,
  recurrenceSchema,
  sizeOf,
  verdict,
  workByLevel,
  type RecurrenceInput,
} from './recurrenceInput';

const source = `function solve(n: number): number {
  if (n <= 1) return 1;                  // a leaf: the recursion stops here
  let work = f(n);                       // splitting and combining, at this size
  for (let i = 0; i < a; i++)            // a subproblems, each of size n / b
    work = work + solve(n / b);
  return work;
}
`;

/** Short enough for a label under a node: 1024 rather than 1.024e3. */
const short = (value: number): string =>
  value >= 10_000 ? value.toExponential(0).replace('e+', 'e') : String(value);

export const masterTheorem = defineAlgorithm({
  id: 'master-theorem',
  name: 'Recurrences and the master theorem',
  category: 'complexity',
  structure: 'tree',
  complexity: {
    time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['recurrence', 'master-theorem', 'recursion-tree', 'divide-and-conquer'],
  source: { ts: source },
  inputSchema: recurrenceSchema,
  generateInput: (seed) => generateRecurrenceInput(seed),
  run(input: RecurrenceInput) {
    const r = recurrenceOf(input);
    const n = sizeOf(input);
    const t = TreeTracer.empty();
    const levels = workByLevel(r, n);
    const depth = levels.length - 1;
    const crit = criticalLabel(r.a, r.b);
    const said = verdict(r);

    const totals: Record<string, number | string> = {};
    const report = () => {
      t.auxiliary('work', 'map', { ...totals });
    };

    const root = t.createNode(`T(${String(n)})`);
    t.line(1)
      .say(
        `T(n) = ${r.label}, which is ${r.example}. The tree below is the recursion drawn out: ` +
          `each node is one call, and the label under it is the work that call does itself, not ` +
          `counting its children. Add a level up and the pattern is the whole answer.`,
      )
      .setRoot(root);
    t.setNodeMeta(root, 'w', short(levels[0] ?? 0));

    // Level by level, so the auxiliary strip fills in the order the argument is made.
    let frontier: { id: string; size: number }[] = [{ id: root, size: n }];
    for (let d = 1; d <= depth; d++) {
      const next: { id: string; size: number }[] = [];
      const size = n / Math.pow(r.b, d);
      const each = size <= 1 ? 1 : r.f(size);
      for (const parent of frontier) {
        for (let i = 0; i < r.a; i++) {
          const child = t.createNode(`T(${String(size)})`);
          t.setChild(parent.id, i === 0 ? 'left' : 'right', child);
          t.setNodeMeta(child, 'w', short(each));
          next.push({ id: child, size });
        }
      }
      totals[`level ${String(d - 1)}`] = short(levels[d - 1] ?? 0);
      // The argument is made a level at a time, so the levels are the phases: the label sits
      // where one level's total has been read off and the next one starts being drawn.
      t.line(4)
        .say(
          size <= 1
            ? `Level ${String(d)} is the leaves: ${plural(Math.pow(r.a, d), 'call')} that stop ` +
                `at once. Level ${String(d - 1)} above them came to ${short(levels[d - 1] ?? 0)}.`
            : `Level ${String(d)} has ${plural(Math.pow(r.a, d), 'call')} of size ` +
                `${String(size)}, each costing ${short(each)}. Level ${String(d - 1)} came to ` +
                `${short(levels[d - 1] ?? 0)}.`,
        )
        .phase(`level ${String(d)}`);
      t.highlightNode(
        next.map((c) => c.id),
        'active',
      );
      report();
      frontier = next;
    }
    totals[`level ${String(depth)}`] = short(levels[depth] ?? 0);
    report();

    const leaves = Math.pow(r.a, depth);
    t.line(2)
      .say(
        `${plural(leaves, 'leaf', 'leaves')} at the bottom. That count is n^(log_b a) = ${crit}, ` +
          `and it is the one number the shape of the tree fixes: ${String(r.a)} branches, each ` +
          `${String(r.b)} times smaller, gives a^(log_b n) leaves however deep it goes.`,
      )
      .highlightNode(
        frontier.map((c) => c.id),
        'visited',
      );
    totals.leaves = leaves;
    totals[`n^log${String(r.b)}(${String(r.a)})`] = crit;
    report();

    const top = levels[0] ?? 0;
    const bottom = levels[depth] ?? 0;
    t.line(3)
      .say(
        `Now compare the two ends. The root does ${short(top)}; the leaves come to ` +
          `${short(bottom)}. ` +
          (said.case === 1
            ? `The leaves win, and they win by enough that every level above them is a smaller ` +
              `slice of a geometric series. The total is dominated by the bottom.`
            : said.case === 3
              ? `The root wins, and it wins by enough that the levels below it shrink ` +
                `geometrically. The total is dominated by the top.`
              : `They are the same size, and so is every level in between — there are ` +
                `${plural(depth + 1, 'level')}, each costing about as much as the last.`),
      )
      .highlightNode([root], 'compare');
    report();

    totals.case = said.case;
    totals.total = said.answer;
    t.line(6)
      .say(
        `Case ${String(said.case)}: ${said.answer}. ` +
          (said.case === 1
            ? `f(n) = ${r.fLabel} grows more slowly than ${crit}, so the leaves pay for ` +
              `everything and the answer is the leaf count.`
            : said.case === 3
              ? `f(n) = ${r.fLabel} grows faster than ${crit}, so the root pays for everything ` +
                `and the answer is f(n) itself.`
              : `f(n) = ${r.fLabel} matches ${crit}, so every level costs the same and the ` +
                `answer is one level's cost times the number of levels — the log.`) +
          ` The theorem is this comparison and nothing else: work out ${crit}, put f(n) beside ` +
          `it, and read off which of the two is doing the paying.`,
      )
      .highlightNode([root], 'found');
    report();
    return t.finish();
  },
});
