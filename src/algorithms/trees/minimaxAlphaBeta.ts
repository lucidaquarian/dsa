import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import type { TreeSide } from '@/engine/trace';
import { gameTreeSchema, generateGameTreeInput, type GameTreeInput } from './variantInput';

const source = `function minimax(node: Node, maximising: boolean): number {
  if (node.leaf) return node.score;          // the only place a position is ever scored
  let best = maximising ? -Infinity : Infinity;
  for (const child of node.children) {
    const value = minimax(child, !maximising);
    best = maximising ? Math.max(best, value) : Math.min(best, value);
  }
  return best;
}

function alphabeta(node: Node, maximising: boolean, alpha: number, beta: number): number {
  if (node.leaf) return node.score;
  let best = maximising ? -Infinity : Infinity;
  for (const child of node.children) {
    const value = alphabeta(child, !maximising, alpha, beta);
    if (maximising) { best = Math.max(best, value); alpha = Math.max(alpha, best); }
    else { best = Math.min(best, value); beta = Math.min(beta, best); }
    if (alpha >= beta) break;                // no later child can change what best becomes
  }
  return best;
}
`;

const show = (x: number): string => (x === Infinity ? '+∞' : x === -Infinity ? '−∞' : String(x));

export const minimaxAlphaBeta = defineAlgorithm({
  id: 'minimax-alpha-beta',
  name: 'Minimax with alpha-beta pruning',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(√(bᵈ))', average: 'O(b^(3d/4))', worst: 'O(bᵈ)' },
    space: 'O(d)',
  },
  tags: ['game tree', 'pruning', 'adversarial search', 'depth-first'],
  source: { ts: source },
  inputSchema: gameTreeSchema,
  generateInput: (seed) => generateGameTreeInput(seed),
  run(input: GameTreeInput) {
    const t = TreeTracer.empty();
    const leaves = input.leaves.slice();
    if (leaves.length < 2) {
      t.line(2)
        .say('A game tree needs at least two positions to choose between.')
        .note('too small');
      return t.finish();
    }

    const maximising = (depth: number): boolean => depth % 2 === 0;
    const player = (depth: number): string => (maximising(depth) ? 'MAX' : 'MIN');
    const depthOf = new Map<string, number>();
    const isLeaf = (id: string): boolean => t.left(id) === null || t.right(id) === null;
    const kids = (id: string): string[] => {
      const left = t.left(id);
      const right = t.right(id);
      return left === null || right === null ? [] : [left, right];
    };
    const at = (id: string): number => depthOf.get(id) ?? 0;

    /** Halves the leaf row until each half is one leaf: the game tree the scores describe. */
    const build = (
      lo: number,
      hi: number,
      depth: number,
      parent: string | null,
      side: TreeSide,
    ): string => {
      const id =
        lo === hi ? t.line(2).createNode(leaves[lo] ?? 0) : t.line(1).createNode(player(depth));
      depthOf.set(id, depth);
      if (parent === null) t.line(1).setRoot(id);
      else t.line(4).setChild(parent, side, id);
      if (lo === hi) return id;
      const mid = (lo + hi) >> 1;
      build(lo, mid, depth + 1, id, 'left');
      build(mid + 1, hi, depth + 1, id, 'right');
      return id;
    };

    t.line(1)
      .say(
        `${plural(leaves.length, 'final position')} sit along the bottom, scored from MAX's ` +
          'point of view. Above them the two players alternate: MAX takes the largest score its ' +
          'children offer, MIN the smallest, because MIN is choosing too.',
      )
      .note('build');
    const root = build(0, leaves.length - 1, 0, null, 'left');
    const size = t.size();

    // ---- plain minimax ---------------------------------------------------------------------
    let plainLeaves = 0;
    const evaluate = (id: string): number => {
      const depth = at(id);
      if (isLeaf(id)) {
        plainLeaves += 1;
        t.line(2)
          .say(
            `Score this position: ${t.value(id)}. That is leaf number ${plainLeaves} of ` +
              `${leaves.length}, and plain minimax will read every one of them.`,
          )
          .visit(id);
        return Number(t.value(id));
      }
      const [left, right] = kids(id);
      const a = evaluate(left ?? id);
      const b = evaluate(right ?? id);
      const best = maximising(depth) ? Math.max(a, b) : Math.min(a, b);
      t.line(6)
        .say(
          `${player(depth)} here picks the ${maximising(depth) ? 'larger' : 'smaller'} of ` +
            `${a} and ${b}: ${best}.`,
        )
        .setNodeValue(id, best);
      return best;
    };

    // Three phases: the tree is built, walked once without pruning, then walked again with it.
    t.line(1)
      .say(
        'First without pruning. The walk goes depth-first to the bottom left and comes back up, ' +
          'because a node cannot choose until it knows what its children are worth.',
      )
      .phase('minimax');
    t.auxiliary('count', 'map', { leaves: leaves.length, minimax: 0 });
    const plainValue = evaluate(root);
    t.line(8)
      .say(
        `With best play the game is worth ${plainValue} to MAX. Every one of ` +
          `${plural(plainLeaves, 'leaf', 'leaves')} was scored to find that out.`,
      )
      .auxiliary('count', 'map', { leaves: leaves.length, minimax: plainLeaves });

    // ---- alpha-beta on the same tree -------------------------------------------------------
    t.clear();
    for (const id of t.ids()) {
      if (!isLeaf(id)) t.setNodeValue(id, player(at(id)));
    }
    t.line(11)
      .say(
        'Now the same tree again, carrying two numbers down the walk: alpha, the best MAX has ' +
          'already secured somewhere above, and beta, the best MIN has. Nothing else changes — ' +
          'the leaves and the rules are identical.',
      )
      .phase('alpha-beta');
    t.auxiliary('window', 'map', { alpha: '−∞', beta: '+∞' });

    let cutLeaves = 0;
    let cuts = 0;
    const pruned: string[] = [];
    const path: string[] = [];

    const subtree = (id: string): string[] => [id, ...kids(id).flatMap(subtree)];

    const search = (id: string, alpha: number, beta: number): number => {
      const depth = at(id);
      path.push(id);
      if (isLeaf(id)) {
        cutLeaves += 1;
        t.line(12)
          .say(`Score this position: ${t.value(id)}. Leaf number ${cutLeaves} scored so far.`)
          .visit(id);
        path.pop();
        return Number(t.value(id));
      }
      t.line(11)
        .say(
          `${player(depth)} to move, with alpha ${show(alpha)} and beta ${show(beta)}: the ` +
            'answer here can only matter if it lands between them.',
        )
        .highlightNode([...path], 'path');
      let best = maximising(depth) ? -Infinity : Infinity;
      let a = alpha;
      let b = beta;
      const children = kids(id);
      for (const [k, child] of children.entries()) {
        const value = search(child, a, b);
        if (maximising(depth)) {
          best = Math.max(best, value);
          a = Math.max(a, best);
        } else {
          best = Math.min(best, value);
          b = Math.min(b, best);
        }
        // `best` keeps an earlier sibling's value when this child fails to improve it, and then
        // the child is not the reason for the bound and cannot be narrated as if it were.
        const bound = maximising(depth) ? 'at least' : 'at most';
        const worse = maximising(depth) ? 'less than' : 'more than';
        t.line(maximising(depth) ? 16 : 17)
          .say(
            (value === best
              ? `That child is worth ${value}, so ${player(depth)} here is ${bound} ${best}.`
              : `That child is worth ${value}, ${worse} the ${best} an earlier child already ` +
                `offered, so ${player(depth)} here is still ${bound} ${best}.`) +
              ` The window is now ${show(a)} to ${show(b)}.`,
          )
          .auxiliary('window', 'map', { alpha: show(a), beta: show(b) });
        if (a >= b) {
          const rest = children.slice(k + 1).flatMap(subtree);
          if (rest.length > 0) {
            cuts += 1;
            pruned.push(...rest);
            const restLeaves = rest.filter(isLeaf).length;
            t.line(18)
              .say(
                `Alpha ${show(a)} has caught up with beta ${show(b)}. The player above has ` +
                  `already got ${show(maximising(depth) ? b : a)} elsewhere and will never come ` +
                  `down this branch, so how good ${player(depth)}'s remaining child is cannot ` +
                  `change the answer. Cut it: ${plural(restLeaves, 'leaf', 'leaves')} never scored.`,
              )
              .highlightNode([...pruned], 'muted');
          }
          break;
        }
      }
      t.line(20)
        .say(`${player(depth)} settles on ${best}.`)
        .setNodeValue(id, best);
      path.pop();
      return best;
    };

    const prunedValue = search(root, -Infinity, Infinity);
    t.highlightNode([], 'path');
    t.auxiliary('window', 'map', { alpha: show(-Infinity), beta: show(Infinity) });
    t.line(20)
      .say(
        `Alpha-beta answers ${prunedValue}, the same number minimax found, from ` +
          `${plural(cutLeaves, 'leaf', 'leaves')} instead of ${plainLeaves}: ` +
          `${plural(cuts, 'cut')} took ${plural(plainLeaves - cutLeaves, 'leaf', 'leaves')} out ` +
          `of ${plural(size, 'node')} of tree. The answer is identical either way, so the count ` +
          'is the only evidence the pruning happened at all.',
      )
      .auxiliary('count', 'map', {
        leaves: leaves.length,
        minimax: plainLeaves,
        'alpha-beta': cutLeaves,
        value: prunedValue,
      });
    return t.finish();
  },
});
