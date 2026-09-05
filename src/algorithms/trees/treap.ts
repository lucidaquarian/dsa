import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import type { TreeSide } from '@/engine/trace';
import { generateTreapInput, priorities, treapSchema, type TreapInput } from './balancedInput';

const source = `function insert(root: Node | null, key: number, prio: number): Node {
  let cur = root, parent: Node | null = null;
  while (cur !== null) { parent = cur; cur = key < cur.key ? cur.left : cur.right; }
  const z = new Node(key, prio);
  if (parent === null) return z;
  if (key < parent.key) parent.left = z; else parent.right = z;
  while (z.parent !== null && z.prio > z.parent.prio) {
    rotate(z.parent, z.parent.left === z ? 'right' : 'left');
  }
  return z.parent === null ? z : root;
}
function rotate(n: Node, dir: 'left' | 'right'): Node {
  const c = dir === 'left' ? n.right! : n.left!;
  setChild(n, flip(dir), dir === 'left' ? c.left : c.right);
  setChild(c, dir, n);
  attach(n.parent, c);
  return c;
}
`;

const flip = (side: TreeSide): TreeSide => (side === 'left' ? 'right' : 'left');

export const treap = defineAlgorithm({
  id: 'treap',
  name: 'Treap (rotations by priority)',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(n)' },
    space: 'O(1)',
  },
  tags: ['treap', 'randomised', 'rotations', 'binary-search-tree'],
  source: { ts: source },
  inputSchema: treapSchema,
  generateInput: (seed) => generateTreapInput(seed),
  run(input: TreapInput) {
    const t = TreeTracer.empty();
    const prio = priorities(input.values, input.prioritySeed);
    const val = (id: string): string => String(t.value(id));
    const priorityOf = (id: string): number => Number(t.node(id).meta.p ?? 0);
    let rotations = 0;

    /** Lifts the child on the far side of `dir` into `n`'s place. */
    const rotate = (n: string, dir: TreeSide, line: number, why: string): void => {
      const c = t.child(n, flip(dir));
      if (c === null) throw new Error(`rotate ${dir} needs a ${flip(dir)} child`);
      const slot = t.parentOf(n);
      const inner = t.child(c, dir);
      rotations += 1;
      t.line(line).say(why).rotate(n, dir);
      t.line(14)
        .say(
          inner === null
            ? `${val(n)}'s ${flip(dir)} slot is empty for now.`
            : `${val(c)}'s ${dir} subtree (${val(inner)}) becomes ${val(n)}'s ${flip(dir)} subtree, and it is still on the correct side of both keys.`,
        )
        .setChild(n, flip(dir), inner);
      t.line(15)
        .say(`${val(n)} becomes the ${dir} child of ${val(c)}.`)
        .setChild(c, dir, n);
      if (slot) {
        t.line(16)
          .say(`${val(c)} takes ${val(n)}'s old place under ${val(slot.parent)}.`)
          .setChild(slot.parent, slot.side, c);
      } else {
        t.line(16)
          .say(`${val(c)} is the new root.`)
          .setRoot(c);
      }
    };

    const insert = (key: number): void => {
      const p = prio.get(key) ?? 1;
      t.line(1).say(`Insert ${key}, which draws priority ${p}.`).note('insert');
      const path: string[] = [];
      let cur = t.root;
      let parent: string | null = null;
      let side: TreeSide = 'left';
      while (cur !== null) {
        const cv = Number(t.value(cur));
        path.push(cur);
        parent = cur;
        side = key < cv ? 'left' : 'right';
        t.line(3)
          .say(
            `${key} ${key < cv ? '<' : '>'} ${cv}: go ${side}, exactly as a plain search tree would.`,
          )
          .highlightNode(path, 'compare');
        cur = t.child(cur, side);
      }
      const z = t.line(4).say(`Create ${key}.`).createNode(key);
      t.line(4).say(`Label it with its priority, ${p}.`).setNodeMeta(z, 'p', p);
      if (parent === null) {
        t.line(5).say(`The tree was empty, so ${key} is the root.`).setRoot(z);
      } else {
        t.line(6)
          .say(
            `Attach ${key} as the ${side} child of ${val(parent)}. The keys are in order; the priorities may not be.`,
          )
          .setChild(parent, side, z);
      }
      let climbed = 0;
      for (;;) {
        const slot = t.parentOf(z);
        if (slot === null) {
          t.line(10)
            .say(
              climbed === 0
                ? `${key} is the root, so there is no priority above it to answer to.`
                : `${key} has climbed to the root: no priority beats ${p}.`,
            )
            .highlightNode([z], 'active');
          break;
        }
        const above = slot.parent;
        if (priorityOf(z) <= priorityOf(above)) {
          t.line(7)
            .say(
              `Priority ${p} is below its parent ${val(above)}'s ${priorityOf(above)}, so the heap order already holds. ${key} stops here.`,
            )
            .highlightNode([z], 'active');
          break;
        }
        t.line(7)
          .say(
            `Priority ${p} beats its parent ${val(above)}'s ${priorityOf(above)}: the heap order is broken.`,
          )
          .highlightNode([above], 'path');
        rotate(
          above,
          flip(slot.side),
          8,
          `Rotate ${flip(slot.side)} around ${val(above)}: ${key} moves up one level and the key order is untouched.`,
        );
        climbed += 1;
      }
      t.clear();
      const n = t.size();
      t.line(10)
        .say(`${key} is in place after ${plural(rotations, 'rotation')} in total.`)
        .auxiliary('treap', 'map', {
          nodes: n,
          height: t.height(t.root),
          best: Math.ceil(Math.log2(n + 1)),
        });
    };

    for (const value of input.values) insert(value);
    if (t.root !== null) {
      t.line(10)
        .say(
          `${plural(t.size(), 'key')} in, and the shape is fixed: it is the plain search tree you would have built by inserting these keys in decreasing priority order, highest first.`,
        )
        .pointer('top', t.root);
    }
    return t.finish();
  },
});
