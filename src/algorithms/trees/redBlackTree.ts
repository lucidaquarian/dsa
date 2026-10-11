import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import type { TreeSide } from '@/engine/trace';
import { generateRedBlackInput, redBlackSchema, type RedBlackInput } from './balancedInput';

const source = `function insert(root: Node | null, key: number): Node {
  let cur = root, parent: Node | null = null;
  while (cur !== null) { parent = cur; cur = key < cur.key ? cur.left : cur.right; }
  const z = new Node(key, RED);
  if (parent === null) root = z;
  else if (key < parent.key) parent.left = z; else parent.right = z;
  while (z.parent !== null && z.parent.colour === RED) {
    const g = z.parent.parent!, u = g.left === z.parent ? g.right : g.left;
    if (colour(u) === RED) {
      z.parent.colour = BLACK; u!.colour = BLACK; g.colour = RED;
      z = g;
    } else {
      if (side(z) !== side(z.parent)) { z = z.parent; rotate(z, side(z)); }
      z.parent!.colour = BLACK; g.colour = RED;
      rotate(g, opposite(side(z.parent!)));
    }
  }
  root.colour = BLACK;
  return root;
}
function remove(root: Node | null, key: number): Node | null {
  let z = find(root, key);
  if (z === null) return root;
  if (z.left !== null && z.right !== null) {
    let y = z.right; while (y.left !== null) y = y.left;
    z.key = y.key;
    z = y;
  }
  const x = z.left ?? z.right, p = z.parent, lost = z.colour;
  transplant(z, x);
  if (lost === BLACK) fixDelete(x, p);
  return root;
}
function fixDelete(x: Node | null, p: Node | null): void {
  while (x !== root && colour(x) === BLACK && p !== null) {
    let w = (x === p.left ? p.right : p.left)!;
    if (w.colour === RED) {
      w.colour = BLACK; p.colour = RED; rotate(p, sideOf(x)); w = farChild(p, x);
    }
    if (colour(w.left) === BLACK && colour(w.right) === BLACK) {
      w.colour = RED; x = p; p = x.parent;
    } else {
      if (colour(outer(w, x)) === BLACK) {
        inner(w, x)!.colour = BLACK; w.colour = RED; rotate(w, flip(sideOf(x))); w = farChild(p, x);
      }
      w.colour = p.colour; p.colour = BLACK; outer(w, x)!.colour = BLACK;
      rotate(p, sideOf(x));
      break;
    }
  }
  if (x !== null) x.colour = BLACK;
}
function rotate(n: Node, dir: 'left' | 'right'): Node {
  const c = dir === 'left' ? n.right! : n.left!;
  setChild(n, flip(dir), dir === 'left' ? c.left : c.right);
  setChild(c, dir, n);
  attach(n.parent, c);
  return c;
}
`;

type Colour = 'R' | 'B';

const flip = (side: TreeSide): TreeSide => (side === 'left' ? 'right' : 'left');

export const redBlackTree = defineAlgorithm({
  id: 'red-black-tree',
  name: 'Red-black tree (insert and delete)',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(log n)',
  },
  tags: ['red-black', 'self-balancing', 'rotations', 'recolouring'],
  source: { ts: source },
  inputSchema: redBlackSchema,
  generateInput: (seed) => generateRedBlackInput(seed),
  run(input: RedBlackInput) {
    const t = TreeTracer.empty();
    let rotations = 0;

    /** The colour label carried by a node; every empty slot counts as black. */
    const colour = (id: string | null): Colour =>
      id === null ? 'B' : ((t.node(id).meta.c as Colour | undefined) ?? 'B');
    const paint = (id: string, c: Colour, line: number, say: string): void => {
      t.line(line).say(say).setNodeMeta(id, 'c', c);
    };
    const val = (id: string): string => String(t.value(id));
    /** Black nodes on any root-to-leaf path, counting the empty slots at the bottom. */
    const blackHeight = (id: string | null): number =>
      id === null ? 1 : (colour(id) === 'B' ? 1 : 0) + blackHeight(t.left(id));

    /**
     * Rotates `n` in `dir`, lifting the child on the other side into its place. The four
     * events are the same four the AVL page emits, so the two pages animate alike.
     */
    const rotate = (n: string, dir: TreeSide, line: number): string => {
      const c = t.child(n, flip(dir));
      if (c === null) throw new Error(`rotate ${dir} needs a ${flip(dir)} child`);
      const slot = t.parentOf(n);
      const inner = t.child(c, dir);
      rotations += 1;
      t.line(line)
        .say(`Rotate ${dir} around ${val(n)}: ${val(c)} moves up into its place.`)
        .rotate(n, dir);
      t.line(55)
        .say(
          inner === null
            ? `${val(n)}'s ${flip(dir)} slot is empty for now.`
            : `${val(c)}'s ${dir} subtree (${val(inner)}) becomes ${val(n)}'s ${flip(dir)} subtree.`,
        )
        .setChild(n, flip(dir), inner);
      t.line(56)
        .say(`${val(n)} becomes the ${dir} child of ${val(c)}.`)
        .setChild(c, dir, n);
      if (slot) {
        t.line(57)
          .say(`${val(c)} takes ${val(n)}'s old place under ${val(slot.parent)}.`)
          .setChild(slot.parent, slot.side, c);
      } else {
        t.line(57)
          .say(`${val(c)} is the new root.`)
          .setRoot(c);
      }
      return c;
    };

    /** Descends from the root the way a plain BST does, lighting the path it walks. */
    const descend = (
      key: number,
      stopOnMatch: boolean,
      line: number,
    ): { at: string | null; parent: string | null; side: TreeSide } => {
      const path: string[] = [];
      let cur = t.root;
      let parent: string | null = null;
      let side: TreeSide = 'left';
      while (cur !== null) {
        const cv = Number(t.value(cur));
        path.push(cur);
        if (stopOnMatch && cv === key) return { at: cur, parent, side };
        parent = cur;
        side = key < cv ? 'left' : 'right';
        t.line(line)
          .say(`${key} ${key < cv ? '<' : '>'} ${cv}: go ${side}.`)
          .highlightNode(path, 'compare');
        cur = t.child(cur, side);
      }
      return { at: null, parent, side };
    };

    const summarise = (line: number, message: string): void => {
      t.clear();
      t.line(line)
        .say(message)
        .auxiliary('tree', 'map', {
          nodes: t.size(),
          black: blackHeight(t.root),
          height: t.height(t.root),
        });
    };

    const insert = (key: number): void => {
      t.line(1).say(`Insert ${key}. A new key always arrives red.`).note('insert');
      const { parent, side } = descend(key, false, 3);
      let z = t.line(4).say(`Create ${key}.`).createNode(key);
      t.line(4)
        .say(`Colour it red, so no root-to-leaf path gains a black node.`)
        .setNodeMeta(z, 'c', 'R');
      if (parent === null)
        t.line(5).say(`The tree was empty, so ${key} becomes the root.`).setRoot(z);
      else
        t.line(6)
          .say(`Attach ${key} as the ${side} child of ${val(parent)}.`)
          .setChild(parent, side, z);

      for (;;) {
        const pInfo = t.parentOf(z);
        if (pInfo === null) break;
        if (colour(pInfo.parent) === 'B') {
          t.line(7)
            .say(`${val(pInfo.parent)} is black, so red ${val(z)} under it breaks nothing.`)
            .highlightNode([z], 'active');
          break;
        }
        const gInfo = t.parentOf(pInfo.parent);
        if (gInfo === null) break;
        const par = pInfo.parent;
        const g = gInfo.parent;
        const u = t.child(g, flip(gInfo.side));
        t.line(7)
          .say(`${val(z)} and its parent ${val(par)} are both red: two reds in a row.`)
          .highlightNode([z], 'active');
        t.line(8)
          .say(
            u === null
              ? `Grandparent ${val(g)}, and the uncle slot is empty, so the uncle counts as black.`
              : `Grandparent ${val(g)}, uncle ${val(u)} (${colour(u) === 'R' ? 'red' : 'black'}).`,
          )
          .highlightNode(u === null ? [par, g] : [par, g, u], 'path');
        if (colour(u) === 'R' && u !== null) {
          t.line(9).say('Red uncle: recolour instead of rotating.').note('I1');
          paint(par, 'B', 10, `Paint the parent ${val(par)} black.`);
          paint(u, 'B', 10, `Paint the uncle ${val(u)} black.`);
          paint(g, 'R', 10, `Paint the grandparent ${val(g)} red; the black counts are unchanged.`);
          t.line(11)
            .say(`The double red may now be at ${val(g)}, so carry on from there.`)
            .highlightNode([g], 'active');
          z = g;
          continue;
        }
        const dir = gInfo.side;
        if (pInfo.side !== dir) {
          t.line(13)
            .say(
              `Black uncle, and ${val(z)} is the inner grandchild: rotate ${val(par)} first to straighten the line.`,
            )
            .note('I2');
          rotate(par, dir, 13);
          z = par;
        }
        const straight = t.parentOf(z);
        if (straight === null) break;
        t.line(14).say(`Now the three sit in a line.`).note('I3');
        paint(straight.parent, 'B', 14, `Paint ${val(straight.parent)} black.`);
        paint(g, 'R', 14, `Paint ${val(g)} red.`);
        rotate(g, flip(dir), 15);
        break;
      }
      if (t.root !== null && colour(t.root) === 'R') {
        paint(t.root, 'B', 18, `The root is always black; paint ${val(t.root)} black.`);
      }
      summarise(19, `${key} is in. ${plural(rotations, 'rotation')} so far.`);
    };

    const fixDelete = (start: string | null, startParent: string | null): void => {
      let x = start;
      let p = startParent;
      while (x !== t.root && colour(x) === 'B' && p !== null) {
        const xSide: TreeSide = t.child(p, 'left') === x ? 'left' : 'right';
        let w = t.child(p, flip(xSide));
        if (w === null) throw new Error('a doubly black slot always has a sibling');
        t.line(35)
          .say(
            `${x === null ? `The empty ${xSide} slot under ${val(p)}` : val(x)} is one black node short. Sibling ${val(w)} has to give one up.`,
          )
          .highlightNode(x === null ? [p, w] : [x, p, w], 'path');
        if (colour(w) === 'R') {
          t.line(37)
            .say(`Case 1: the sibling ${val(w)} is red.`)
            .note('D1');
          paint(w, 'B', 38, `Paint ${val(w)} black.`);
          paint(p, 'R', 38, `Paint ${val(p)} red.`);
          rotate(p, xSide, 38);
          const next = t.child(p, flip(xSide));
          if (next === null) throw new Error('case 1 leaves a black sibling behind');
          w = next;
          t.line(38)
            .say(
              `${val(w)} is the new sibling, and it is black. Now one of the other cases applies.`,
            )
            .highlightNode(x === null ? [p, w] : [x, p, w], 'path');
        }
        const outerSide = flip(xSide);
        if (colour(t.left(w)) === 'B' && colour(t.right(w)) === 'B') {
          t.line(40)
            .say(
              `Case 2: both of ${val(w)}'s children are black, so the sibling can afford to turn red.`,
            )
            .note('D2');
          paint(
            w,
            'R',
            41,
            `Paint ${val(w)} red: now both sides of ${val(p)} are one black short.`,
          );
          x = p;
          p = t.parentOf(x)?.parent ?? null;
          t.line(41)
            .say(`Push the shortage up to ${val(x)} and carry on from there.`)
            .highlightNode([x], 'active');
          continue;
        }
        if (colour(t.child(w, outerSide)) === 'B') {
          const near = t.child(w, xSide);
          if (near === null) throw new Error('case 3 needs a red inner nephew');
          t.line(43)
            .say(
              `Case 3: the outer nephew is black but the inner one (${val(near)}) is red. Turn it into case 4.`,
            )
            .note('D3');
          paint(near, 'B', 44, `Paint ${val(near)} black.`);
          paint(w, 'R', 44, `Paint ${val(w)} red.`);
          rotate(w, outerSide, 44);
          const next = t.child(p, outerSide);
          if (next === null) throw new Error('case 3 leaves a sibling behind');
          w = next;
        }
        const outer = t.child(w, outerSide);
        if (outer === null) throw new Error('case 4 needs a red outer nephew');
        t.line(46)
          .say(`Case 4: the outer nephew ${val(outer)} is red. One rotation ends it.`)
          .note('D4');
        paint(w, colour(p), 46, `${val(w)} takes ${val(p)}'s colour.`);
        paint(p, 'B', 46, `Paint ${val(p)} black.`);
        paint(
          outer,
          'B',
          46,
          `Paint ${val(outer)} black, which is the black node the short side was missing.`,
        );
        rotate(p, xSide, 47);
        t.line(48).say('Every path has its black count back. The fixup is done.').note('done');
        x = t.root;
        break;
      }
      if (x !== null && colour(x) === 'R') {
        paint(x, 'B', 51, `Paint ${val(x)} black, which absorbs the missing black node.`);
      }
    };

    const remove = (key: number): void => {
      t.line(21).say(`Delete ${key}.`).note('delete');
      const found = descend(key, true, 22).at;
      if (found === null) {
        t.line(23).say(`${key} is not in the tree, so there is nothing to delete.`).note('absent');
        summarise(23, `${key} was not there; the tree is unchanged.`);
        return;
      }
      let z = found;
      t.line(22).say(`Found ${key}.`).highlightNode([z], 'found');
      if (t.left(z) !== null && t.right(z) !== null) {
        let y = t.right(z);
        if (y === null) throw new Error('unreachable: right child checked above');
        while (t.left(y) !== null) {
          const next = t.left(y);
          if (next === null) break;
          y = next;
        }
        t.line(25)
          .say(`${key} has two children, so take the in-order successor ${val(y)} instead.`)
          .pointer('succ', y);
        t.line(26)
          .say(`Copy ${val(y)} into the node that held ${key}; the colours do not move.`)
          .setNodeValue(z, t.value(y));
        z = y;
        t.line(27)
          .say(`Now ${val(z)} is the node to unlink, and it has at most one child.`)
          .highlightNode([z], 'found');
      }
      const x = t.left(z) ?? t.right(z);
      const slot = t.parentOf(z);
      const lost = colour(z);
      t.line(29)
        .say(
          `${val(z)} is ${lost === 'B' ? 'black' : 'red'}${x === null ? ' and a leaf' : `, and ${val(x)} takes its place`}.`,
        )
        .note('unlink');
      if (slot === null)
        t.line(30)
          .say(x === null ? 'The tree becomes empty.' : `${val(x)} becomes the root.`)
          .setRoot(x);
      else
        t.line(30)
          .say(
            x === null
              ? `${val(slot.parent)}'s ${slot.side} slot becomes empty.`
              : `Hang ${val(x)} into ${val(slot.parent)}'s ${slot.side} slot.`,
          )
          .setChild(slot.parent, slot.side, x);
      const removed = val(z);
      t.line(30).say(`Remove ${removed}.`).deleteNode(z);
      if (lost === 'B') {
        t.line(31)
          .say(`A black node left the tree, so one path is short. Repair it.`)
          .note('double black');
        fixDelete(x, slot?.parent ?? null);
      } else {
        t.line(31)
          .say(`${removed} was red, so no path lost a black node. Nothing to repair.`)
          .note('red leaf');
      }
      summarise(32, `${key} is out. ${plural(rotations, 'rotation')} so far.`);
    };

    for (const value of input.values) insert(value);
    const deletions = Math.max(0, Math.min(input.deletions, input.values.length));
    for (const value of input.values.slice(0, deletions)) remove(value);
    return t.finish();
  },
});
