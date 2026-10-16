import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import type { TreeSide } from '@/engine/trace';
import {
  clampIndex,
  clampSpan,
  generateSegmentInput,
  segmentSchema,
  type SegmentInput,
} from './segmentInput';

const source = `function build(node: number, lo: number, hi: number): void {
  if (lo === hi) { sum[node] = a[lo]; return; }        // a leaf owns one index
  const mid = (lo + hi) >> 1;
  build(2 * node, lo, mid);
  build(2 * node + 1, mid + 1, hi);
  sum[node] = sum[2 * node] + sum[2 * node + 1];
}

function update(node: number, lo: number, hi: number, i: number, v: number): void {
  if (lo === hi) { sum[node] = v; return; }
  const mid = (lo + hi) >> 1;
  if (i <= mid) update(2 * node, lo, mid, i, v);
  else update(2 * node + 1, mid + 1, hi, i, v);
  sum[node] = sum[2 * node] + sum[2 * node + 1];
}

function query(node: number, lo: number, hi: number, l: number, r: number): number {
  if (r < lo || hi < l) return 0;                      // disjoint: nothing to add
  if (l <= lo && hi <= r) return sum[node];            // covered: take it whole
  const mid = (lo + hi) >> 1;
  return query(2 * node, lo, mid, l, r) +
         query(2 * node + 1, mid + 1, hi, l, r);
}
`;

export const segmentTree = defineAlgorithm({
  id: 'segment-tree',
  name: 'Segment tree',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(n)',
  },
  tags: ['range query', 'divide and conquer', 'point update'],
  source: { ts: source },
  inputSchema: segmentSchema,
  generateInput: (seed) => generateSegmentInput(seed),
  run(input: SegmentInput) {
    const t = TreeTracer.empty();
    // Copied: `run` must never write through to the caller's input, or a second run differs.
    const values = input.values.slice();
    const n = values.length;
    if (n === 0) {
      t.line(1).say('There are no values, so there is no tree to build.').note('empty');
      return t.finish();
    }

    const id = (node: number) => `s${node}`;
    const label = (lo: number, hi: number) => (lo === hi ? `${lo}` : `${lo}–${hi}`);
    const at = (node: number) => Number(t.value(id(node)));

    // ---- build ----------------------------------------------------------------
    // Three stages, and the two notes name the boundaries into the second and the third. The
    // build is not one of the labels, and it is the unlabelled majority of the run: it reaches
    // 55% of the track at its shortest and 85% at its longest across the schema, so both ticks
    // sit in the back half of the axis and nothing at all is named to the left of them. That is
    // the page's shape rather than a gap to be filled — the build is one recursion that descends
    // and returns interleaved, with no single turn a one-word label would be true of.
    //
    // Each note trails the step that sets its phase's picture rather than riding it, because
    // `phaseTicks` puts its tick on the note's own step and a note changes nothing: a note that
    // led would mark the step before, still showing the phase above it.
    const build = (
      node: number,
      lo: number,
      hi: number,
      parent: number | null,
      side: TreeSide,
    ): number => {
      const self = id(node);
      const covers = label(lo, hi);
      const leaf = lo === hi;
      if (leaf) {
        t.line(2)
          .say(`${covers} is a single index, so this node simply holds ${values[lo] ?? 0}.`)
          .createNode(values[lo] ?? 0, self);
      } else {
        t.line(1)
          .say(
            `This node is made responsible for ${covers}. It starts empty: it cannot know its sum until both halves report back.`,
          )
          .createNode(0, self);
      }
      if (parent === null) t.setRoot(self);
      else t.setChild(id(parent), side, self);

      if (leaf) {
        t.setNodeMeta(self, 'r', covers);
        return values[lo] ?? 0;
      }
      const mid = (lo + hi) >> 1;
      t.line(3)
        .say(
          `Cut ${covers} down the middle at ${mid}: the left child takes ${label(lo, mid)}, the right takes ${label(mid + 1, hi)}.`,
        )
        .setNodeMeta(self, 'r', covers);
      const left = build(2 * node, lo, mid, node, 'left');
      const right = build(2 * node + 1, mid + 1, hi, node, 'right');
      const total = left + right;
      t.line(6)
        .say(`Both halves of ${covers} have reported: ${left} + ${right} = ${total}.`)
        .setNodeValue(self, total);
      return total;
    };

    const whole = build(1, 0, n - 1, null, 'left');
    t.line(6)
      .say(
        `The tree is built: ${plural(2 * n - 1, 'node')} for ${plural(n, 'value')}. The leaves are the array; every node above stores the sum of the slice beneath it and never reads the array itself, and the root holds ${whole}. Halving at each step means the tree is only ${plural(Math.ceil(Math.log2(n)) + 1, 'level')} deep.`,
      )
      .highlightNode([id(1)], 'found');

    // ---- point update ---------------------------------------------------------
    const target = clampIndex(input.updateIndex, n);
    const fresh = Number.isFinite(input.updateValue) ? Math.trunc(input.updateValue) : 0;
    const before = values[target] ?? 0;
    const path: string[] = [];

    const update = (node: number, lo: number, hi: number): number => {
      const self = id(node);
      const covers = label(lo, hi);
      path.push(self);
      if (lo === hi) {
        t.line(10)
          .say(`Index ${target} lives here. Overwrite ${before} with ${fresh}.`)
          .setNodeValue(self, fresh);
        // The whole accumulated path is re-sent: a highlight group is replaced, not added to.
        t.highlightNode([...path], 'path');
        return fresh;
      }
      const mid = (lo + hi) >> 1;
      const goLeft = target <= mid;
      t.line(goLeft ? 12 : 13)
        .say(
          `${covers} contains index ${target}, and ${target} ${goLeft ? `is at most ${mid}` : `is above ${mid}`}, so only the ${goLeft ? 'left' : 'right'} child can hold it. The other half is untouched.`,
        )
        .highlightNode([...path], 'path');
      if (goLeft) update(2 * node, lo, mid);
      else update(2 * node + 1, mid + 1, hi);
      const total = at(2 * node) + at(2 * node + 1);
      t.line(14)
        .say(
          `On the way back up, ${covers} re-adds its two children: ${at(2 * node)} + ${at(2 * node + 1)} = ${total}.`,
        )
        .setNodeValue(self, total);
      return total;
    };

    t.line(9)
      .say(
        `Now set index ${target} to ${fresh}. Only the nodes whose slice contains ${target} can change, and that is one node per level.`,
      )
      .highlightNode([], 'found');
    t.phase('update');
    const updatedRoot = update(1, 0, n - 1);
    values[target] = fresh;
    t.auxiliary('update', 'map', {
      'index set': target,
      'new value': fresh,
      'nodes rewritten': path.length,
      'nodes left alone': 2 * n - 1 - path.length,
    });
    t.line(14)
      .say(
        `Done: ${plural(path.length, 'node')} rewritten out of ${2 * n - 1}, and the root moved from ${whole} to ${updatedRoot}. Recomputing the array's sum from scratch would have read every value.`,
      )
      .highlightNode([...path], 'path');

    // ---- range query ----------------------------------------------------------
    const [from, to] = clampSpan(input.queryFrom, input.queryTo, n);
    const span = label(from, to);
    const taken: string[] = [];
    const skipped: string[] = [];
    const straddled: string[] = [];

    const query = (node: number, lo: number, hi: number): number => {
      const self = id(node);
      const covers = label(lo, hi);
      if (to < lo || hi < from) {
        skipped.push(self);
        t.line(18)
          .say(
            `${covers} lies entirely outside ${span}. It contributes nothing, and neither can anything beneath it, so the whole subtree is dropped in one test.`,
          )
          .highlightNode([...skipped], 'muted');
        return 0;
      }
      if (from <= lo && hi <= to) {
        taken.push(self);
        t.line(19)
          .say(
            `${covers} sits entirely inside ${span}, so the stored ${at(node)} is exactly right. Its children are never opened.`,
          )
          .highlightNode([...taken], 'found');
        return at(node);
      }
      straddled.push(self);
      const mid = (lo + hi) >> 1;
      t.line(20)
        .say(
          `${covers} straddles an edge of ${span} — partly wanted, partly not — so it has to ask both children.`,
        )
        .highlightNode([...straddled], 'visited');
      const left = query(2 * node, lo, mid);
      const right = query(2 * node + 1, mid + 1, hi);
      t.line(21)
        .say(`${covers} adds what its children reported: ${left} + ${right} = ${left + right}.`)
        .highlightNode([...straddled], 'visited');
      return left + right;
    };

    t.line(17)
      .say(
        `Ask for the sum of ${span}. The walk starts at the root and each node answers with one of three moves: skip it, take it whole, or split.`,
      )
      .highlightNode([], 'path');
    t.phase('query');
    const answer = query(1, 0, n - 1);
    t.auxiliary('query', 'map', {
      span,
      answer,
      'taken whole': taken.length,
      'skipped whole': skipped.length,
      'split open': straddled.length,
    });
    t.line(22)
      .say(
        `The sum of ${span} is ${answer}, from ${plural(taken.length, 'node')} taken whole. At most two nodes per level are ever split, so the walk stays logarithmic however wide the range is.`,
      )
      .highlightNode([...taken], 'found');
    return t.finish();
  },
});
