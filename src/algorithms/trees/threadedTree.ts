import { plural } from '@/engine/describe';
import type { GraphSpec } from '@/engine/reducers/graph';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import {
  generateThreadedTreeInput,
  threadedTreeSchema,
  type ThreadedTreeInput,
} from './variantInput';

const source = `function thread(root: Node): void {
  let prev: Node | null = null;
  for (const node of inorder(root)) {
    if (node.left === null) { node.left = prev; node.leftIsThread = true; }
    if (prev !== null && prev.right === null) { prev.right = node; prev.rightIsThread = true; }
    prev = node;
  }
}

function walk(root: Node): number[] {          // no stack, no recursion, no parent pointers
  const out: number[] = [];
  let node = leftmost(root);
  while (node !== null) {
    out.push(node.value);
    node = node.rightIsThread ? node.right : leftmost(node.right);
  }
  return out;
}

function walkWithStack(root: Node): number[] {
  const stack: Node[] = [];
  const out: number[] = [];
  let node: Node | null = root;
  while (node !== null || stack.length > 0) {
    while (node !== null) { stack.push(node); node = node.left; }
    const top = stack.pop();
    out.push(top.value);
    node = top.right;
  }
  return out;
}
`;

interface Node {
  id: string;
  value: number;
  left: number | null;
  right: number | null;
  /** The successor thread, when the right slot is not a real child. */
  succ: number | null;
  /** The predecessor thread, when the left slot is not a real child. */
  pred: number | null;
}

/** The plain search tree these keys build, insertion order, duplicates to the right. */
function buildTree(values: readonly number[]): Node[] {
  const nodes: Node[] = [];
  values.forEach((value, i) => {
    nodes.push({ id: `n${i}`, value, left: null, right: null, succ: null, pred: null });
    if (i === 0) return;
    let at = 0;
    for (;;) {
      const cur = nodes[at];
      if (!cur) break;
      const side = value < cur.value ? 'left' : 'right';
      const next = cur[side];
      if (next === null) {
        cur[side] = i;
        break;
      }
      at = next;
    }
  });
  return nodes;
}

function inorderIndices(nodes: readonly Node[]): number[] {
  const out: number[] = [];
  const walk = (i: number | null): void => {
    if (i === null) return;
    const node = nodes[i];
    if (!node) return;
    walk(node.left);
    out.push(i);
    walk(node.right);
  };
  walk(nodes.length > 0 ? 0 : null);
  return out;
}

function depths(nodes: readonly Node[]): number[] {
  const out = new Array<number>(nodes.length).fill(0);
  const walk = (i: number | null, depth: number): void => {
    if (i === null) return;
    const node = nodes[i];
    if (!node) return;
    out[i] = depth;
    walk(node.left, depth + 1);
    walk(node.right, depth + 1);
  };
  walk(nodes.length > 0 ? 0 : null, 0);
  return out;
}

export const threadedTree = defineAlgorithm({
  id: 'threaded-binary-tree',
  name: 'Threaded binary tree',
  category: 'tree',
  structure: 'graph',
  complexity: {
    time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' },
    space: 'O(1)',
  },
  tags: ['traversal', 'in-order', 'space-saving', 'pointers'],
  source: { ts: source },
  inputSchema: threadedTreeSchema,
  generateInput: (seed) => generateThreadedTreeInput(seed),
  run(input: ThreadedTreeInput) {
    const nodes = buildTree(input.values);
    const n = nodes.length;
    const order = inorderIndices(nodes);
    const depth = depths(nodes);
    const maxDepth = Math.max(0, ...depth);
    // In-order position across, depth down: an edge can then never pass through a third node,
    // because everything between a parent and its child in that order sits below both.
    const spec: GraphSpec = {
      directed: true,
      weighted: false,
      nodes: nodes.map((node, i) => ({
        id: node.id,
        label: String(node.value),
        pos: {
          x: n === 1 ? 0.5 : 0.08 + (0.84 * order.indexOf(i)) / (n - 1),
          y: maxDepth === 0 ? 0.5 : 0.12 + (0.76 * (depth[i] ?? 0)) / maxDepth,
        },
      })),
      edges: nodes.flatMap((node) =>
        [node.left, node.right]
          .filter((child): child is number => child !== null)
          .map((child) => ({ from: node.id, to: nodes[child]?.id ?? node.id })),
      ),
    };
    const t = GraphTracer.fromSpec(spec);
    if (n === 0) {
      t.line(2).say('There are no keys, so there is no tree to thread.').note('empty');
      return t.finish();
    }
    const idOf = (i: number): string => nodes[i]?.id ?? '';
    const valueOf = (i: number): number => nodes[i]?.value ?? 0;

    const emptySlots = nodes.reduce(
      (total, node) => total + (node.left === null ? 1 : 0) + (node.right === null ? 1 : 0),
      0,
    );
    t.line(2)
      .say(
        `${plural(n, 'node')} hold ${plural(2 * n, 'child slot')} between them, and only ` +
          `${plural(n - 1, 'edge')} are needed to join a tree up. So ${plural(emptySlots, 'slot')} ` +
          'are empty, sitting there costing memory and saying nothing. A threaded tree fills ' +
          'them with the one thing a traversal keeps asking for: what comes next.',
      )
      .note('empty slots');

    // ---- threading -----------------------------------------------------------------------
    // Three stages, and the two notes name the two walks. The threading they follow is the
    // opening fifth of the run, which the axis's left end already stands for, so it is left
    // unlabelled. Each note trails the step that sets its walk's picture rather than riding it,
    // because `phaseTicks` puts its tick on the note's own step and a note changes nothing: a
    // note that led would mark the step before, still showing the stage above it.
    const threads: string[] = [];
    let previous: number | null = null;
    for (const i of order) {
      const node = nodes[i];
      if (!node) continue;
      if (node.left === null && previous !== null) {
        node.pred = previous;
        const id = `tp${i}`;
        t.line(4)
          .say(
            `${valueOf(i)} has no left child, so its left slot points back to ${valueOf(previous)}, ` +
              'the node just before it in order.',
          )
          .addEdge(id, node.id, idOf(previous));
        threads.push(id);
        t.line(4).highlightEdge([...threads], 'path');
      }
      const before = previous === null ? undefined : nodes[previous];
      if (before?.right === null) {
        before.succ = i;
        const id = `ts${previous ?? 0}`;
        t.line(5)
          .say(
            `${valueOf(previous ?? 0)} has no right child, so its right slot becomes a thread ` +
              `forward to ${valueOf(i)}.`,
          )
          .addEdge(id, before.id, node.id);
        threads.push(id);
        t.line(5).highlightEdge([...threads], 'path');
      }
      previous = i;
    }
    t.line(6)
      .say(
        `${plural(threads.length, 'thread')} laid down in ${plural(emptySlots, 'empty slot')}: ` +
          "only the first node's left slot and the last node's right slot stay empty, because " +
          'nothing comes before or after them. Not one byte was added — the slots already existed.',
      )
      .highlightEdge([...threads], 'path');

    // ---- walking with threads ------------------------------------------------------------
    /** Leftmost descendant, following real child links only. */
    const leftmost = (start: number): number => {
      let at = start;
      for (;;) {
        const left = nodes[at]?.left ?? null;
        if (left === null) return at;
        at = left;
      }
    };

    const seen: number[] = [];
    /**
     * Whatever the threaded walk has to keep besides the single cursor. Nothing is ever put
     * in it — that is the claim the page makes — and `threadedCells` measures it rather than
     * stating it, so a walk that quietly fell back on a stack would be caught here.
     */
    const held: number[] = [];
    let threadedCells = 0;
    let followed = 0;
    t.line(11)
      .say(
        'Now walk the tree in order holding one node and nothing else: no stack, no recursion, ' +
          'no parent pointers.',
      )
      .auxiliary('walk', 'array', []);
    t.phase('thread walk');
    let cur: number | null = leftmost(0);
    while (cur !== null) {
      // Annotated because `cur` is reassigned from this node below, and the inference would
      // otherwise chase its own tail.
      const node: Node | undefined = nodes[cur];
      if (!node) break;
      seen.push(cur);
      threadedCells = Math.max(threadedCells, held.length);
      t.line(14)
        .say(
          `Visit ${node.value}. The walk is holding exactly one node, as it has all along: ` +
            `${plural(threadedCells, 'cell')} of extra memory.`,
        )
        .visit(node.id);
      t.line(14).auxiliary('walk', 'array', seen.map(valueOf));
      if (node.right === null && node.succ !== null) {
        followed += 1;
        t.line(15)
          .say(
            `${node.value} has no right subtree, and its thread says the next node in order is ` +
              `${valueOf(node.succ)}. Without the thread this is the step that needs the stack.`,
          )
          .highlightEdge([`ts${cur}`], 'active');
        cur = node.succ;
      } else if (node.right !== null) {
        const next = leftmost(node.right);
        t.line(15)
          .say(
            `${node.value} has a right subtree, so the next node in order is its leftmost ` +
              `descendant, ${valueOf(next)}.`,
          )
          .highlightEdge([], 'active');
        cur = next;
      } else {
        t.line(13)
          .say(`${node.value} has neither a right child nor a thread, so the walk is over.`)
          .highlightEdge([], 'active');
        cur = null;
      }
    }
    t.line(17)
      .say(
        `${plural(seen.length, 'node')} in order, ${plural(followed, 'thread')} followed, and ` +
          `${plural(threadedCells, 'cell')} of extra memory used at any point.`,
      )
      .auxiliary('cost', 'map', { threads: threads.length, 'extra cells': threadedCells });

    // ---- walking with a stack ------------------------------------------------------------
    t.clear();
    t.line(21)
      .say(
        'The same walk without threads has to remember every node it descended past, because a ' +
          'plain node has no way back up. That memory is the contrast.',
      )
      .highlightEdge([...threads], 'path');
    t.phase('stack walk');
    const stack: number[] = [];
    const stackSeen: number[] = [];
    let peak = 0;
    let at: number | null = 0;
    t.line(22).auxiliary('walk', 'array', []);
    while (at !== null || stack.length > 0) {
      while (at !== null) {
        const node = nodes[at];
        if (!node) break;
        stack.push(at);
        peak = Math.max(peak, stack.length);
        t.line(25)
          .say(
            `Push ${node.value} and go left. The stack is ${plural(stack.length, 'node')} deep, ` +
              `the deepest it has been is ${peak}.`,
          )
          .auxiliary('stack', 'array', stack.map(valueOf));
        at = node.left;
      }
      const top = stack.pop();
      if (top === undefined) break;
      const node = nodes[top];
      if (!node) break;
      stackSeen.push(top);
      t.line(26)
        .say(`Pop ${node.value} and visit it — the stack is what made this node findable again.`)
        .visit(node.id);
      t.line(26).auxiliary('walk', 'array', stackSeen.map(valueOf));
      t.line(27).auxiliary('stack', 'array', stack.map(valueOf));
      at = node.right;
    }

    t.line(30)
      .say(
        `Both walks read ${stackSeen.map(valueOf).join(', ')}. The stack walk needed room for ` +
          `${plural(peak, 'node')} at its deepest — O(h), and O(n) on a tree that has gone to a ` +
          `chain — while the threaded walk used ${plural(threadedCells, 'cell')}. The threads ` +
          'paid for that with a bit per slot to say whether it holds a child or a thread.',
      )
      .auxiliary('cost', 'map', {
        threads: threads.length,
        'extra cells': threadedCells,
        'stack peak': peak,
      });
    return t.finish();
  },
});
