import { plural } from '@/engine/describe';
import { applyTreeEvent, createTreeSnapshot } from '@/engine/reducers/tree';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import type { TreeEvent, TreeSide, TreeSnapshot } from '@/engine/trace';
import {
  clampSpan,
  generateSegmentLazyInput,
  segmentLazySchema,
  type SegmentLazyInput,
} from './segmentInput';

const source = `function apply(node: number, lo: number, hi: number, k: number): void {
  sum[node] += k * (hi - lo + 1);          // every value under it rose by k
  if (lo < hi) lazy[node] += k;            // a leaf has no children to owe
}

function push(node: number, lo: number, hi: number): void {
  if (lazy[node] === 0) return;            // nothing parked here
  const mid = (lo + hi) >> 1;
  apply(2 * node, lo, mid, lazy[node]);
  apply(2 * node + 1, mid + 1, hi, lazy[node]);
  lazy[node] = 0;                          // handed on, not lost
}

function update(node, lo, hi, l, r, k): void {
  if (r < lo || hi < l) return;                              // disjoint
  if (l <= lo && hi <= r) { apply(node, lo, hi, k); return; } // covered: tag and stop
  push(node, lo, hi);
  const mid = (lo + hi) >> 1;
  update(2 * node, lo, mid, l, r, k);
  update(2 * node + 1, mid + 1, hi, l, r, k);
  sum[node] = sum[2 * node] + sum[2 * node + 1];
}

function query(node, lo, hi, l, r): number {
  if (r < lo || hi < l) return 0;
  if (l <= lo && hi <= r) return sum[node];
  push(node, lo, hi);                      // pay the debt before looking below
  const mid = (lo + hi) >> 1;
  return query(2 * node, lo, mid, l, r) +
         query(2 * node + 1, mid + 1, hi, l, r);
}
`;

const nodeId = (node: number) => `s${node}`;
const label = (lo: number, hi: number) => (lo === hi ? `${lo}` : `${lo}–${hi}`);

/**
 * The finished tree, built without events. Building it step by step is the `segment-tree`
 * page's job; this page starts where that one ends so every step on screen is about tags.
 */
function builtTree(values: readonly number[]): TreeSnapshot {
  let s = createTreeSnapshot();
  const add = (event: TreeEvent): void => {
    s = applyTreeEvent(s, event);
  };
  const build = (
    node: number,
    lo: number,
    hi: number,
    parent: number | null,
    side: TreeSide,
  ): number => {
    const id = nodeId(node);
    const leaf = lo === hi;
    add({ type: 'createNode', id, value: leaf ? (values[lo] ?? 0) : 0 });
    if (parent === null) add({ type: 'setRoot', id });
    else add({ type: 'setChild', parent: nodeId(parent), side, child: id });
    add({ type: 'setNodeMeta', id, key: 'r', value: label(lo, hi) });
    if (leaf) return values[lo] ?? 0;
    const mid = (lo + hi) >> 1;
    const total =
      build(2 * node, lo, mid, node, 'left') + build(2 * node + 1, mid + 1, hi, node, 'right');
    add({ type: 'setNodeValue', id, value: total });
    return total;
  };
  build(1, 0, values.length - 1, null, 'left');
  return s;
}

export const segmentTreeLazy = defineAlgorithm({
  id: 'segment-tree-lazy',
  name: 'Segment tree with lazy propagation',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(n)',
  },
  tags: ['range update', 'lazy propagation', 'range query'],
  source: { ts: source },
  inputSchema: segmentLazySchema,
  generateInput: (seed) => generateSegmentLazyInput(seed),
  run(input: SegmentLazyInput) {
    const values = input.values.slice();
    const n = values.length;
    if (n === 0) {
      const empty = TreeTracer.empty();
      empty.line(14).say('There are no values, so there is no tree to tag.').note('empty');
      return empty.finish();
    }

    const t = new TreeTracer(builtTree(values));
    const at = (node: number) => Number(t.value(nodeId(node)));
    const tagOf = (node: number) => Number(t.node(nodeId(node)).meta['+'] ?? 0);
    /** Nodes currently carrying a tag, in the order they got one; re-sent on every change. */
    const tagged: string[] = [];
    const retag = (): void => {
      t.highlightNode([...tagged], 'swap');
    };
    const forget = (id: string): void => {
      const i = tagged.indexOf(id);
      if (i >= 0) tagged.splice(i, 1);
    };

    const addend = Number.isFinite(input.addend) ? Math.trunc(input.addend) : 1;
    const [uFrom, uTo] = clampSpan(input.updateFrom, input.updateTo, n);
    const [qFrom, qTo] = clampSpan(input.queryFrom, input.queryTo, n);
    const uSpan = label(uFrom, uTo);
    const qSpan = label(qFrom, qTo);
    let pushes = 0;
    let touched = 0;

    // Two phases: the range update that parks tags, then the query that forces them down.
    t.line(14)
      .say('The tree is already built and every node holds the sum of its slice.')
      .highlightNode([nodeId(1)], 'active');
    t.line(14)
      .say(
        `Now add ${addend} to every value in ${uSpan}. Walking down to each of those ${plural(uTo - uFrom + 1, 'leaf', 'leaves')} would cost as much as touching the array, so the trick is to stop early and leave a note.`,
      )
      .phase(`update ${uSpan}`);

    /** `apply`: the slice's sum rises immediately, and the children are told later, or never. */
    const apply = (
      node: number,
      lo: number,
      hi: number,
      k: number,
      head: number,
      why: string,
    ): number => {
      const self = nodeId(node);
      const len = hi - lo + 1;
      const raised = at(node) + k * len;
      t.line(head)
        .say(
          len === 1
            ? `${why} Its single value rises by ${k}, from ${at(node)} to ${raised}.`
            : `${why} All ${plural(len, 'value')} beneath it rise by ${k}, so its sum rises by ${k} × ${len} = ${k * len}, from ${at(node)} to ${raised}.`,
        )
        .setNodeValue(self, raised);
      if (lo < hi) {
        const carried = tagOf(node) + k;
        t.line(3)
          .say(
            `Park a tag of +${carried} on ${label(lo, hi)}. The node's own sum is already right; the tag is the debt its children have not been told about.`,
          )
          .setNodeMeta(self, '+', carried);
        if (!tagged.includes(self)) tagged.push(self);
        retag();
      }
      return raised;
    };

    /** `push`: hand the parked tag to both children and clear it here. */
    const push = (node: number, lo: number, hi: number): void => {
      const self = nodeId(node);
      const k = tagOf(node);
      if (k === 0) return;
      pushes++;
      const mid = (lo + hi) >> 1;
      t.line(7)
        .say(
          `${label(lo, hi)} is about to be opened, and it is carrying +${k}. Everything below it is out of date, so the tag has to be paid before anything under it can be read.`,
        )
        .highlightNode([self], 'active');
      apply(2 * node, lo, mid, k, 9, `Hand +${k} down to ${label(lo, mid)}.`);
      apply(2 * node + 1, mid + 1, hi, k, 10, `Hand +${k} down to ${label(mid + 1, hi)}.`);
      forget(self);
      t.line(11)
        .say(
          `${label(lo, hi)} owes nothing now: the debt moved one level down rather than disappearing, which is why the sums stay correct.`,
        )
        .setNodeMeta(self, '+', null);
      retag();
    };

    // ---- range update ---------------------------------------------------------
    const skipped: string[] = [];
    const update = (node: number, lo: number, hi: number): number => {
      const self = nodeId(node);
      const covers = label(lo, hi);
      touched++;
      if (uTo < lo || hi < uFrom) {
        skipped.push(self);
        t.line(15)
          .say(`${covers} is outside ${uSpan} altogether, so nothing under it changes.`)
          .highlightNode([...skipped], 'muted');
        return at(node);
      }
      if (uFrom <= lo && hi <= uTo) {
        return apply(
          node,
          lo,
          hi,
          addend,
          16,
          `${covers} lies entirely inside ${uSpan}, so stop here.`,
        );
      }
      push(node, lo, hi);
      const mid = (lo + hi) >> 1;
      t.line(18)
        .say(
          `${covers} is only partly inside ${uSpan}, so it cannot be settled with one number. Split it.`,
        )
        .highlightNode([self], 'active');
      update(2 * node, lo, mid);
      update(2 * node + 1, mid + 1, hi);
      const total = at(2 * node) + at(2 * node + 1);
      t.line(21)
        .say(`${covers} re-adds its children: ${at(2 * node)} + ${at(2 * node + 1)} = ${total}.`)
        .setNodeValue(self, total);
      return total;
    };

    const afterUpdate = update(1, 0, n - 1);
    const parked = tagged.length;
    t.line(21)
      .say(
        `The range update is finished after touching ${plural(touched, 'node')}, leaving ${plural(tagged.length, 'tag')} parked. The root already reads ${afterUpdate}, yet not one leaf under a tagged node has been rewritten — those values are still stale, and the tags are the only record of it.`,
      )
      .highlightNode([...tagged], 'swap');

    // ---- range query, which is what forces the tags down ----------------------
    const taken: string[] = [];
    const straddled: string[] = [];
    let visited = 0;
    const query = (node: number, lo: number, hi: number): number => {
      const self = nodeId(node);
      const covers = label(lo, hi);
      visited++;
      if (qTo < lo || hi < qFrom) {
        t.line(25)
          .say(
            `${covers} is outside ${qSpan}. Skipped whole, tag or no tag — an unread subtree never needs settling.`,
          )
          .highlightNode([self], 'muted');
        return 0;
      }
      if (qFrom <= lo && hi <= qTo) {
        taken.push(self);
        t.line(26)
          .say(
            `${covers} is entirely inside ${qSpan}, and its own sum is already up to date, so take ${at(node)} without opening it.`,
          )
          .highlightNode([...taken], 'found');
        return at(node);
      }
      push(node, lo, hi);
      straddled.push(self);
      const mid = (lo + hi) >> 1;
      t.line(28)
        .say(`${covers} straddles an edge of ${qSpan}, so both children have to be asked.`)
        .highlightNode([...straddled], 'visited');
      const left = query(2 * node, lo, mid);
      const right = query(2 * node + 1, mid + 1, hi);
      t.line(29)
        .say(`${covers} adds what its children reported: ${left} + ${right} = ${left + right}.`)
        .highlightNode([...straddled], 'visited');
      return left + right;
    };

    t.line(24)
      .say(
        `Now ask for the sum of ${qSpan}. This is where the tags are collected: any node the query wants to open must first hand its tag to its children.`,
      )
      .phase(`query ${qSpan}`);
    t.highlightNode([], 'muted');
    const answer = query(1, 0, n - 1);
    t.auxiliary('lazy', 'map', {
      added: `+${addend} across ${uSpan}`,
      'nodes the update tagged': parked,
      'tags pushed down': pushes,
      'tags still parked': tagged.length,
      query: qSpan,
      answer: answer,
      'nodes read by the query': visited,
    });
    t.line(30)
      .say(
        `The sum of ${qSpan} is ${answer}. ${plural(pushes, 'tag')} had to be pushed down to get it, and ${plural(tagged.length, 'tag')} is still parked on a subtree nobody has asked about — work that will only ever be done if someone asks.`,
      )
      .highlightNode([...taken], 'found');
    return t.finish();
  },
});
