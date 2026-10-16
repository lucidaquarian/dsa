import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import type { CellRef } from '@/engine/trace';
import { GridTracer } from '@/engine/tracer';
import {
  generateVeb,
  membersOf,
  NONE,
  queryOf,
  SQRT_U,
  UNIVERSE,
  vebSchema,
  type VebInput,
} from './vebInput';

const source = `function successor(v: VEB, x: number): number {
  const c = Math.floor(x / v.sqrtU);
  const i = x % v.sqrtU;
  if (v.cluster[c].max > i) {
    return c * v.sqrtU + successor(v.cluster[c], i);
  }
  const next = successor(v.summary, c);
  if (next === NONE) return NONE;
  return next * v.sqrtU + v.cluster[next].min;
}
`;

export const vanEmdeBoas = defineAlgorithm({
  id: 'van-emde-boas-tree',
  name: 'Van Emde Boas tree',
  category: 'tree',
  structure: 'grid',
  complexity: {
    time: { best: 'O(log log u)', average: 'O(log log u)', worst: 'O(log log u)' },
    space: 'O(u)',
  },
  tags: ['integer-keys', 'successor', 'recursive', 'conceptual'],
  source: { ts: source },
  inputSchema: vebSchema,
  generateInput: (seed) => generateVeb(seed),
  run(input: VebInput) {
    const members = membersOf(input);
    const query = queryOf(input);
    const clusters = Array.from({ length: SQRT_U }, (_, c) =>
      members.filter((v) => Math.floor(v / SQRT_U) === c).map((v) => v % SQRT_U),
    );
    const summary = clusters.map((c) => c.length > 0);
    // The summary on top and one row per cluster: a value's cluster is its row and its position
    // within the cluster is its column, which is exactly the two halves of its four-bit index.
    const t = GridTracer.empty(SQRT_U + 1, SQRT_U, {
      rowLabels: ['sum', ...Array.from({ length: SQRT_U }, (_, c) => `c${String(c)}`)],
      colLabels: Array.from({ length: SQRT_U }, (_, i) => String(i)),
    });

    const cell = (value: number): CellRef => [Math.floor(value / SQRT_U) + 1, value % SQRT_U];
    const qc = Math.floor(query / SQRT_U);
    const qi = query % SQRT_U;
    let steps = 0;

    // Left plain, deliberately, where its build-then-query siblings are labelled. Both phases
    // here — the fill, then the one successor query — begin on a step that carries a state event
    // of its own (the first `setCell`; the pointer that marks the query's cell), and a marker
    // cannot ride one: it is its own event. Labelling them would mean adding two narration-only
    // steps to a run of eighteen, which is the spacer the axis rule exists to keep out. 'setup'
    // stays a plain marker at step 1, where the axis's left end already is.
    t.line(2)
      .say(
        `A universe of ${String(UNIVERSE)}, split into ${String(SQRT_U)} clusters of ` +
          `${String(SQRT_U)}. A value's cluster is the top two bits of its index and its column ` +
          `is the bottom two, so putting one in is arithmetic rather than a search.`,
      )
      .note('setup');
    const filled: CellRef[] = [];
    for (const value of members) {
      const c = Math.floor(value / SQRT_U);
      const i = value % SQRT_U;
      filled.push(cell(value));
      t.line(2)
        .say(
          `${String(value)} is ${String(c)} × ${String(SQRT_U)} + ${String(i)}: ` +
            `cluster ${String(c)}, column ${String(i)}.`,
        )
        .setCell(c + 1, i, value);
      if (t.cell(0, c) === null) {
        t.line(2)
          .say(`Cluster ${String(c)} was empty, so the summary has to record that it is not now.`)
          .setCell(0, c, 'yes');
      }
    }
    t.line(3)
      .say(
        `${plural(members.length, 'member')} in: ${members.join(', ')}. The summary row is the ` +
          `same structure over a universe of ${String(SQRT_U)}, and that is the recursion.`,
      )
      .highlightCell([...filled], 'sorted');

    t.line(3)
      .say(
        `The successor of ${String(query)}: cluster ${String(qc)}, position ${String(qi)}. ` +
          `Look there first.`,
      )
      .pointer('x', [qc + 1, qi]);
    steps++;
    const inCluster = (clusters[qc] ?? []).filter((i) => i > qi);
    const answer = ((): number => {
      if (inCluster.length > 0) {
        const found = Math.min(...inCluster);
        t.line(5)
          .say(
            `Cluster ${String(qc)} holds ${String(qc * SQRT_U + found)}, above ` +
              `${String(query)}. The recursion stops in the cluster it started in.`,
          )
          .highlightCell([cell(qc * SQRT_U + found)], 'found');
        return qc * SQRT_U + found;
      }
      t.line(4)
        .say(
          `Nothing in cluster ${String(qc)} is above ${String(query)}, so the answer is in a ` +
            `later cluster. Which one is a successor question on the summary — the same question ` +
            `on a universe of ${String(SQRT_U)} instead of ${String(UNIVERSE)}.`,
        )
        .highlightCell(
          Array.from({ length: SQRT_U }, (_, i) => [qc + 1, i] as CellRef),
          'muted',
        );
      steps++;
      const nextCluster = summary.findIndex((full, c) => full && c > qc);
      t.line(7)
        .say(
          nextCluster === -1
            ? `The summary has nothing after cluster ${String(qc)}: ${String(query)} is the largest member.`
            : `The summary says cluster ${String(nextCluster)} is the next non-empty one.`,
        )
        .highlightCell(
          Array.from({ length: SQRT_U }, (_, i) => [0, i] as CellRef).filter(([, i]) => i > qc),
          'compare',
        );
      if (nextCluster === -1) return NONE;
      steps++;
      const smallest = Math.min(...(clusters[nextCluster] ?? []));
      t.line(9)
        .say(
          `Its smallest member is ${String(nextCluster * SQRT_U + smallest)}, and that is the ` +
            `answer. Three steps, none of them a scan.`,
        )
        .highlightCell([cell(nextCluster * SQRT_U + smallest)], 'found');
      return nextCluster * SQRT_U + smallest;
    })();

    t.pointer('x', null);
    t.highlightCell([], 'muted');
    t.highlightCell([], 'compare');
    const scanned = answer === NONE ? UNIVERSE - query - 1 : answer - query;
    // Which of the three returns produced the answer: the query's own cluster, the summary
    // reporting nothing above it, or the next cluster's minimum.
    const answerLine = answer === NONE ? 8 : Math.floor(answer / SQRT_U) === qc ? 5 : 9;
    t.line(answerLine)
      .say(
        (answer === NONE
          ? `No successor: ${String(query)} is the largest member. `
          : `Successor of ${String(query)} is ${String(answer)}. `) +
          `${plural(steps, 'step')} against the ${plural(scanned, 'place')} a scan would have ` +
          `read — ` +
          (steps < scanned
            ? `fewer, though not by much at this size.`
            : `no fewer: the scan had hardly anything to read. The walk pays for the depth, ` +
              `not for the distance to the answer, so it reads fewer places only when the gap ` +
              `is wide — and four bits cap the gap at fifteen.`) +
          ` The depth is log log u: two levels here, six for a universe of 2^64, where a scan ` +
          `reads until the heat death of the sun.`,
      )
      .pathCell(answer === NONE ? [] : [cell(answer)]);
    t.auxiliary('cost', 'map', {
      answer: answer === NONE ? 'none' : answer,
      steps,
      scanned,
    });
    return t.finish();
  },
});
