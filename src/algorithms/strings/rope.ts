import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import {
  cleanText,
  generateRopeInput,
  MAX_ROPE_TEXT,
  pieceStarts,
  ropePieces,
  ropeSchema,
  type RopeInput,
} from './suffixStructuresInput';

const source = `const leaf = (text) => ({ text, size: text.length });

function concat(a, b) {                 // O(1): not one character is copied
  if (a === null) return b;
  if (b === null) return a;
  return { left: a, right: b, weight: a.size, size: a.size + b.size };
}

function charAt(node, i) {
  while (node.text === undefined) {
    if (i < node.weight) node = node.left;      // weight = length of the left subtree
    else { i -= node.weight; node = node.right; }
  }
  return node.text[i];
}

function split(node, i) {               // the first i characters, and the rest
  if (node.text !== undefined) {
    if (i === 0) return [null, node];
    if (i === node.size) return [node, null];
    return [leaf(node.text.slice(0, i)), leaf(node.text.slice(i))];  // the only copying
  }
  if (i <= node.weight) {
    const [a, b] = split(node.left, i);
    return [a, concat(b, node.right)];  // the whole right subtree comes along untouched
  }
  const [a, b] = split(node.right, i - node.weight);
  return [concat(node.left, a), b];
}
`;

export interface RopeNode {
  id: string;
  /** Leaves only; internal nodes hold null. */
  text: string | null;
  left: string | null;
  right: string | null;
  /** Characters in this subtree. */
  size: number;
}

/** The string a rope spells, read left to right. The reference every operation is checked against. */
export function ropeText(nodes: ReadonlyMap<string, RopeNode>, root: string | null): string {
  if (root === null) return '';
  const node = nodes.get(root);
  if (!node) return '';
  if (node.text !== null) return node.text;
  return ropeText(nodes, node.left) + ropeText(nodes, node.right);
}

/** Characters in the left subtree, which is what an internal node stores instead of the text. */
function weightOf(nodes: ReadonlyMap<string, RopeNode>, id: string): number {
  const left = nodes.get(id)?.left;
  if (left === null || left === undefined) return 0;
  return nodes.get(left)?.size ?? 0;
}

export const rope = defineAlgorithm({
  id: 'rope',
  name: 'Rope (string as a tree)',
  category: 'string',
  structure: 'tree',
  complexity: {
    time: { best: 'O(1) concat', average: 'O(log n) split', worst: 'O(n) unbalanced' },
    space: 'O(n)',
  },
  tags: ['rope', 'string', 'concatenation', 'split', 'persistent'],
  source: { ts: source },
  inputSchema: ropeSchema('stringtrees', 4),
  generateInput: generateRopeInput,
  run(input: RopeInput) {
    const text = cleanText(input.text, MAX_ROPE_TEXT);
    const pieces = ropePieces(text);
    const starts = pieceStarts(pieces);
    const t = TreeTracer.empty();

    const nodes = new Map<string, RopeNode>();
    let counter = 0;
    const fresh = (): string => `r${counter++}`;

    const result: Record<string, string | number> = {};
    if (text.length < 4 || pieces.length < 2) {
      t.line(1)
        .say('A text this short fits in one leaf, so there is no tree to build.')
        .auxiliary('rope', 'map', { reads: text });
      return t.finish();
    }

    // Leaves first: a rope stores the text in pieces, and every operation from here on moves
    // pieces about rather than characters.
    t.line(1)
      .say(
        `A rope keeps the string in pieces at the leaves of a binary tree. Here "${text}" is ` +
          `cut into ${plural(pieces.length, 'piece')}. Each internal node stores one number, ` +
          'the weight: how many characters sit in its left subtree. Nothing stores the whole ' +
          'string, and no operation below ever needs it.',
      )
      // Emitted, not merely armed: the first leaf arms its own sentence before anything has
      // been emitted, so this opening — what a rope is — was discarded unread.
      .note('pieces at the leaves');
    const leafIds: string[] = [];
    for (const [k, piece] of pieces.entries()) {
      const id = fresh();
      nodes.set(id, { id, text: piece, left: null, right: null, size: piece.length });
      leafIds.push(id);
      t.line(1).say(
        `Leaf ${k}: "${piece}", the characters at positions ${starts[k] ?? 0} to ` +
          `${(starts[k] ?? 0) + piece.length - 1}.`,
      );
      t.createNode(piece, id);
    }

    /** One node above two ropes. The only thing it records is how long the left one is. */
    const concat = (a: string | null, b: string | null, line: number, message: string): string => {
      if (a === null) return b ?? '';
      if (b === null) return a;
      const id = fresh();
      const size = (nodes.get(a)?.size ?? 0) + (nodes.get(b)?.size ?? 0);
      nodes.set(id, { id, text: null, left: a, right: b, size });
      t.line(line).say(message);
      t.createNode(nodes.get(a)?.size ?? 0, id);
      t.line(line).setChild(id, 'left', a);
      t.line(line).setChild(id, 'right', b);
      return id;
    };

    // Balanced rather than a chain: concatenation is O(1) whatever shape it makes, but the walks
    // below cost the height, and a chain of five leaves is a linked list with extra steps.
    const build = (from: number, to: number): string => {
      if (to - from === 1) return leafIds[from] ?? '';
      const mid = Math.floor((from + to) / 2);
      const left = build(from, mid);
      const right = build(mid, to);
      return concat(
        left,
        right,
        3,
        `Joining the piece${mid - from === 1 ? '' : 's'} for "${ropeText(nodes, left)}" and ` +
          `"${ropeText(nodes, right)}": one new node, weight ${nodes.get(left)?.size ?? 0}. ` +
          'Concatenation copies nothing at all — it makes a node and points it at the two ropes ' +
          'it was given, which is why a rope is worth having.',
      );
    };
    let root = build(0, leafIds.length);
    t.line(6).setRoot(root);

    result.reads = ropeText(nodes, root);
    t.line(6)
      .say(
        `The rope is built: ${plural(nodes.size, 'node')} for ${plural(text.length, 'character')}, ` +
          `and ${plural(pieces.length - 1, 'concatenation')} that copied nothing. Reading the ` +
          'leaves left to right spells the string back.',
      )
      .auxiliary('rope', 'map', { ...result });

    // Indexing: the weights say which way to go, so no leaf but the answer is ever looked at.
    const index = Math.min(Math.max(0, input.at), text.length - 1);
    let at = root;
    let remaining = index;
    let steps = 0;
    // Three operations follow the build, and the scrubber names each: the walk down to one
    // character, the split, and the concatenation that puts the halves back the other way round.
    // Each note stands on its own rather than closing the chain that introduces its phase: a
    // note is an emit, so a chained one takes the line and the sentence for itself and leaves
    // the step that draws the change silent.
    t.phase('index');
    t.line(10).say(
      `Where is character ${index}? Walk down from the root. At each node the weight says how ` +
        'many characters lie to the left, which is all that is needed to choose a side.',
    );
    t.pointer('i', at);
    for (;;) {
      const node = nodes.get(at);
      if (node?.text !== null) break;
      const weight = weightOf(nodes, at);
      steps++;
      if (remaining < weight) {
        t.line(11).say(
          `${remaining} is less than the weight ${weight}, so the character is in the left ` +
            'subtree and the index is unchanged.',
        );
        at = node.left ?? at;
      } else {
        t.line(12).say(
          `${remaining} is at least the weight ${weight}, so the character is on the right. ` +
            `Skipping the whole left subtree costs one subtraction: the index becomes ` +
            `${remaining - weight}.`,
        );
        remaining -= weight;
        at = node.right ?? at;
      }
      t.pointer('i', at);
      t.line(11).highlightNode([at], 'active');
    }
    const found = nodes.get(at)?.text?.[remaining] ?? '';
    result['char at'] = `${index} = ${found}`;
    t.line(14)
      .say(
        `The walk ends at the leaf "${nodes.get(at)?.text ?? ''}", and character ${remaining} of ` +
          `it is '${found}'. That took ${plural(steps, 'step')}, one per level, and read one ` +
          'leaf. A flat string would have answered in one step — indexing is what a rope gives ' +
          'up. What it buys is everything below.',
      )
      .auxiliary('rope', 'map', { ...result });
    t.line(14).highlightNode([at], 'found');

    // The split. Only the leaf the cut falls inside is ever rewritten.
    const cut = Math.min(Math.max(1, input.at), text.length - 1);
    let copied = 0;
    let created = 0;

    const path: { id: string; side: 'left' | 'right' }[] = [];
    let walk = root;
    let offset = cut;
    for (;;) {
      const node = nodes.get(walk);
      if (node?.text !== null) break;
      const weight = weightOf(nodes, walk);
      if (offset <= weight) {
        path.push({ id: walk, side: 'left' });
        walk = node.left ?? walk;
      } else {
        path.push({ id: walk, side: 'right' });
        offset -= weight;
        walk = node.right ?? walk;
      }
    }
    const cutLeaf = walk;
    const leafText = nodes.get(cutLeaf)?.text ?? '';

    t.phase('split');
    t.line(17)
      .say(
        `Now split the rope before position ${cut}, into the first ${plural(cut, 'character')} ` +
          `and the rest. The walk down is the one just seen; what happens on the way back up is ` +
          'the operation.',
      )
      .highlightNode([...path.map((p) => p.id), cutLeaf], 'compare');
    t.line(17).highlightNode([], 'found');
    t.line(17).pointer('i', null);

    let leftAcc: string | null;
    let rightAcc: string | null;
    // Two arms, not three. `offset` starts at `cut`, which is clamped to at least 1; the descent
    // either leaves it alone (going left) or subtracts a weight it is strictly greater than
    // (going right), so it is at least 1 at the leaf. A third arm for `offset === 0` — "the cut
    // falls on the start of this leaf" — was unreachable, and the case it was written for arrives
    // here instead: a cut on a leaf boundary is `offset === leafText.length` of the leaf before
    // it. Line 19 of the listing — `if (i === 0) return [null, node]` — stays, because the
    // function needs it for a caller that asks to split at 0; it is this page's clamp, not the
    // algorithm, that never asks. Widen the clamp and the sweep in `numbersTheSentenceNamed`
    // fails on the arm below quoting "0 characters in", which is where the arm goes back.
    if (offset === leafText.length) {
      leftAcc = cutLeaf;
      rightAcc = null;
      t.line(20).say(
        `Position ${cut} falls exactly on the end of the leaf "${leafText}", so no leaf has to ` +
          'be cut and not one character is copied.',
      );
      t.highlightNode([cutLeaf], 'active');
    } else {
      const before = leafText.slice(0, offset);
      const after = leafText.slice(offset);
      copied = leafText.length;
      t.line(21).say(
        `The cut lands inside the leaf "${leafText}", ${plural(offset, 'character')} in. This is ` +
          `the one place characters move: the piece becomes "${before}" and "${after}". ` +
          `${plural(copied, 'character')} copied — the size of one piece, not the size of the ` +
          'string.',
      );
      const l = fresh();
      const r = fresh();
      nodes.set(l, { id: l, text: before, left: null, right: null, size: before.length });
      nodes.set(r, { id: r, text: after, left: null, right: null, size: after.length });
      t.deleteNode(cutLeaf);
      nodes.delete(cutLeaf);
      t.line(21).createNode(before, l);
      t.line(21).createNode(after, r);
      created += 2;
      leftAcc = l;
      rightAcc = r;
    }

    // Unwinding. Each node on the path is thrown away and replaced by one concatenation, so the
    // split touches a node per level and leaves every other subtree exactly where it was.
    for (let k = path.length - 1; k >= 0; k--) {
      const step = path[k];
      if (!step) continue;
      const node = nodes.get(step.id);
      if (!node) continue;
      const sibling = step.side === 'left' ? node.right : node.left;
      const carried = ropeText(nodes, sibling);
      const message =
        `Back at the node above: the cut went ${step.side}, so its ${
          step.side === 'left' ? 'right' : 'left'
        } subtree — "${carried}" — is entirely on ${
          step.side === 'left' ? 'the far side of the cut' : 'the near side of the cut'
        } and comes along whole. One concatenation takes its place, joining ` +
        `"${ropeText(nodes, step.side === 'left' ? rightAcc : sibling)}" to ` +
        `"${ropeText(nodes, step.side === 'left' ? sibling : leftAcc)}".`;
      // The replacement is made before the old node goes, so the tree keeps a root while the
      // seam is rebuilt; deleting first leaves every fragment loose and the drawing shrinks to
      // the strip along the top for as long as that takes.
      // Counted at the call site, not inside `concat`: `build` calls it too, and those nodes are
      // the original tree rather than nodes the split made. `sibling` is never null — every node
      // on `path` is internal, so both its children exist — so the only null operand is the
      // accumulator, and `concat` returns the other side untouched without making a node.
      if (step.side === 'left') {
        if (rightAcc !== null) created++;
        rightAcc = concat(rightAcc, sibling, 25, message);
      } else {
        if (leftAcc !== null) created++;
        leftAcc = concat(sibling, leftAcc, 28, message);
      }
      t.line(step.side === 'left' ? 25 : 28).deleteNode(step.id);
      nodes.delete(step.id);
      if (k === 0 && leftAcc !== null) t.line(17).setRoot(leftAcc);
    }

    const leftText = ropeText(nodes, leftAcc);
    const rightText = ropeText(nodes, rightAcc);
    if (leftAcc !== null && t.root !== leftAcc) t.line(17).setRoot(leftAcc);
    // `copied` is set only where a leaf is split, so `copied === 0` is exactly the boundary cut
    // the branch above has just described: no leaf was destroyed, and both summaries below would
    // otherwise claim one was.
    t.line(17)
      .say(
        copied === 0
          ? `Two ropes: "${leftText}" and "${rightText}". The cut fell on a leaf boundary, so ` +
              `between them they hold every leaf the original had, whole: ` +
              `${plural(created, 'node')} made and not one character moved, against ` +
              `${plural(text.length, 'character')} a flat string would have had to copy to ` +
              'split the same way. The second rope has no parent, so it is drawn on its own ' +
              'above the first.'
          : `Two ropes: "${leftText}" and "${rightText}". Between them they still hold every ` +
              `leaf the original had except the one that was cut. ` +
              `${plural(copied, 'character')} copied and ${plural(created, 'node')} made, ` +
              `against ${plural(text.length, 'character')} a flat string would have had to copy ` +
              'to split the same way. The second rope has no parent, so it is drawn on its own ' +
              'above the first.',
      )
      .highlightNode([], 'compare');

    // Concatenation is what makes the split worth doing: putting the halves back the other way
    // round is one node, whatever the two ropes hold.
    t.phase('rejoin');
    const rotated = concat(
      rightAcc,
      leftAcc,
      3,
      `And back together the other way round. Joining "${rightText}" to "${leftText}" is one ` +
        'new node and two pointers — no character is looked at, let alone moved.',
    );
    created++;
    t.line(6).setRoot(rotated);
    root = rotated;

    result.reads = ropeText(nodes, root);
    result.copied = copied;
    result['flat copy'] = text.length;
    result.nodes = nodes.size;
    t.line(6)
      .say(
        `The rope now spells "${ropeText(nodes, root)}" — the original rotated about position ` +
          `${cut}. Doing that to a flat string means writing out all ` +
          `${plural(text.length, 'character')}; the rope ` +
          (copied === 0
            ? 'wrote nothing at all — the cut fell between two pieces, so no piece had to be ' +
              `split — and rearranged ${plural(created, 'node')}. That is `
            : `wrote ${plural(copied, 'character')}, the one piece the cut fell inside, and ` +
              `rearranged ${plural(created, 'node')}. That is `) +
          'the trade: indexing costs a walk instead of an offset, and every edit costs the ' +
          'height of the tree instead of the length of the string.',
      )
      .auxiliary('rope', 'map', { ...result });
    return t.finish();
  },
});
