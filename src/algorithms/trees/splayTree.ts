import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import type { TreeSide } from '@/engine/trace';
import { generateSplayInput, splaySchema, type SplayInput } from './balancedInput';

const source = `function access(root: Node | null, key: number): Node | null {
  let x = root, last = null;
  while (x !== null && x.key !== key) { last = x; x = key < x.key ? x.left : x.right; }
  const target = x ?? last;
  return target === null ? null : splay(target);
}
function splay(x: Node): Node {
  while (x.parent !== null) {
    const p = x.parent, g = p.parent;
    if (g === null) rotate(p, lift(x));
    else if (side(x) === side(p)) {
      rotate(g, lift(p));
      rotate(p, lift(x));
    } else {
      rotate(p, lift(x));
      rotate(g, lift(x));
    }
  }
  return x;
}
function lift(c: Node): 'left' | 'right' {
  return c.parent!.left === c ? 'right' : 'left';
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

export const splayTree = defineAlgorithm({
  id: 'splay-tree',
  name: 'Splay tree (splaying on access)',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(1)', average: 'O(log n)', worst: 'O(n)' },
    space: 'O(1)',
  },
  tags: ['splay', 'self-adjusting', 'rotations', 'amortised'],
  source: { ts: source },
  inputSchema: splaySchema,
  generateInput: (seed) => generateSplayInput(seed),
  run(input: SplayInput) {
    const t = TreeTracer.fromBst(input.values);
    const val = (id: string): string => String(t.value(id));

    /** Lifts `c` above its parent; the direction is fixed by the side `c` sits on. */
    const rotate = (n: string, dir: TreeSide, line: number): void => {
      const c = t.child(n, flip(dir));
      if (c === null) throw new Error(`rotate ${dir} needs a ${flip(dir)} child`);
      const slot = t.parentOf(n);
      const inner = t.child(c, dir);
      t.line(line)
        .say(`Rotate ${dir} around ${val(n)}: ${val(c)} moves up.`)
        .rotate(n, dir);
      t.line(26)
        .say(
          inner === null
            ? `${val(n)}'s ${flip(dir)} slot is empty for now.`
            : `${val(c)}'s ${dir} subtree (${val(inner)}) becomes ${val(n)}'s ${flip(dir)} subtree.`,
        )
        .setChild(n, flip(dir), inner);
      t.line(27)
        .say(`${val(n)} becomes the ${dir} child of ${val(c)}.`)
        .setChild(c, dir, n);
      if (slot) {
        t.line(28)
          .say(`${val(c)} takes ${val(n)}'s old place under ${val(slot.parent)}.`)
          .setChild(slot.parent, slot.side, c);
      } else {
        t.line(28)
          .say(`${val(c)} is the new root.`)
          .setRoot(c);
      }
    };

    /** The side `id` hangs off its parent on, and so the rotation that lifts it. */
    const liftDir = (id: string): { parent: string; side: TreeSide; dir: TreeSide } => {
      const slot = t.parentOf(id);
      if (slot === null) throw new Error('lift() needs a parent');
      return { parent: slot.parent, side: slot.side, dir: flip(slot.side) };
    };

    const splay = (x: string): void => {
      for (;;) {
        const first = t.parentOf(x);
        if (first === null) break;
        const p = first.parent;
        const above = t.parentOf(p);
        if (above === null) {
          t.line(10)
            .say(`Zig: ${val(x)} is a child of the root, so one rotation finishes the climb.`)
            .note('zig');
          rotate(p, liftDir(x).dir, 10);
          continue;
        }
        const g = above.parent;
        if (first.side === above.side) {
          t.line(11)
            .say(
              `Zig-zig: ${val(x)}, ${val(p)} and ${val(g)} lean the same way. Rotate the grandparent first.`,
            )
            .note('zig-zig');
          rotate(g, liftDir(p).dir, 12);
          rotate(p, liftDir(x).dir, 13);
        } else {
          t.line(14)
            .say(
              `Zig-zag: ${val(x)} bends back the other way. Rotate the parent, then the grandparent.`,
            )
            .note('zig-zag');
          rotate(p, liftDir(x).dir, 15);
          rotate(g, liftDir(x).dir, 16);
        }
      }
    };

    /** One access: walk down comparing, then splay whatever the walk landed on. */
    const access = (key: number, ordinal: string): number => {
      let comparisons = 0;
      const path: string[] = [];
      let x = t.root;
      let last: string | null = null;
      t.line(1).say(`${ordinal} access to ${key}.`).note('access');
      while (x !== null) {
        const xv = Number(t.value(x));
        comparisons += 1;
        path.push(x);
        if (xv === key) break;
        last = x;
        const side: TreeSide = key < xv ? 'left' : 'right';
        t.line(3)
          .say(
            `${key} ${key < xv ? '<' : '>'} ${xv}: go ${side}. That is ${plural(comparisons, 'comparison')} so far.`,
          )
          .highlightNode(path, 'compare');
        x = t.child(x, side);
      }
      const target = x ?? last;
      if (target === null) {
        t.line(5).say('The tree is empty, so there is nothing to splay.').note('empty');
        return comparisons;
      }
      if (x === null) {
        t.line(4)
          .say(
            `${key} is not here. A splay tree still splays the last node it looked at, ${val(target)}.`,
          )
          .highlightNode([target], 'active');
      } else {
        t.line(4)
          .say(
            `Found ${key} after ${plural(comparisons, 'comparison')}, at depth ${path.length}. Now splay it to the root.`,
          )
          .highlightNode([target], 'active');
      }
      splay(target);
      t.clear();
      t.line(19)
        .say(`${val(target)} is the root now.`)
        .highlightNode([target], 'found');
      return comparisons;
    };

    const first = access(input.key, 'First');
    t.line(19)
      .say(
        `That access cost ${plural(first, 'comparison')}, and it rebuilt the tree on the way back up. Now ask for ${input.key} again.`,
      )
      .auxiliary('cost', 'map', { key: input.key, first });
    const again = access(input.key, 'Second');
    t.line(19)
      .say(
        `${plural(again, 'comparison')} this time instead of ${first}: the previous access left ${input.key} at the top, and every node it passed is nearer the root too.`,
      )
      .auxiliary('cost', 'map', { key: input.key, first, again });
    if (t.root !== null) t.pointer('key', t.root);
    return t.finish();
  },
});
