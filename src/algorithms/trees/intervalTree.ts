import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import type { TreeSide } from '@/engine/trace';
import {
  generateIntervalTreeInput,
  intervalsOf,
  intervalTreeSchema,
  type IntervalTreeInput,
} from './variantInput';

const source = `function insert(root: Node | null, lo: number, hi: number): Node {
  if (root === null) return { lo, hi, max: hi, left: null, right: null };
  root.max = Math.max(root.max, hi);       // the augmentation, fixed up on the way down
  if (lo < root.lo) root.left = insert(root.left, lo, hi);
  else root.right = insert(root.right, lo, hi);
  return root;
}

function stab(x: Node | null, p: number, out: Interval[]): void {
  if (x === null) return;
  if (x.lo <= p && p <= x.hi) out.push(x);
  if (x.left !== null && x.left.max >= p) stab(x.left, p, out);
  if (x.right !== null && p >= x.lo) stab(x.right, p, out);
}
`;

const DASH = '–';
const label = (lo: number, hi: number): string => `${lo}${DASH}${hi}`;

export const intervalTree = defineAlgorithm({
  id: 'interval-tree',
  name: 'Interval tree (stabbing query)',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n + k)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['augmented tree', 'intervals', 'pruning', 'binary-search-tree'],
  source: { ts: source },
  inputSchema: intervalTreeSchema,
  generateInput: (seed) => generateIntervalTreeInput(seed),
  run(input: IntervalTreeInput) {
    const t = TreeTracer.empty();
    const intervals = intervalsOf(input);
    if (intervals.length === 0) {
      t.line(2).say('There are no intervals, so there is no tree to build.').note('empty');
      return t.finish();
    }
    const point = Number.isFinite(input.point) ? Math.trunc(input.point) : 1;

    /** The endpoints a node draws, read back out of its own label. */
    const span = (id: string): [number, number] => {
      const [lo, hi] = String(t.value(id)).split(DASH).map(Number);
      return [lo ?? 0, hi ?? 0];
    };
    const maxOf = (id: string): number => Number(t.node(id).meta.m ?? 0);
    const subtree = (id: string | null): string[] => {
      if (id === null) return [];
      return [id, ...subtree(t.left(id)), ...subtree(t.right(id))];
    };

    // ---- build ---------------------------------------------------------------------------
    // Two phases: the tree is built once, then one stabbing query walks it. 'start' is at step 1,
    // where the axis's left end already is, so it stays a plain marker; the build is marked on
    // the first interval's own step, below, rather than on a sentence in front of it.
    t.line(2)
      .say(
        'A plain search tree on the interval starts answers "which interval begins here". It ' +
          'cannot answer "which intervals cover this point", because an interval that begins ' +
          'far to the left may still reach it.',
      )
      .note('start');

    for (const [lo, hi] of intervals) {
      const fresh = t
        .line(2)
        .say(`Insert ${label(lo, hi)}.`)
        .createNode(label(lo, hi));
      t.line(2).setNodeMeta(fresh, 'm', hi);
      if (t.root === null) {
        t.line(2)
          .say(
            `${label(lo, hi)} is the first interval, so it is the root, and its own end ${hi} is the largest endpoint below it.`,
          )
          .setRoot(fresh);
        // The build, named where it begins: the root is in, and the augmentation this sentence
        // describes is line 3's work, which every insert from here on does on the way down.
        t.line(3)
          .say(
            'Each node is also told the largest endpoint anywhere beneath it, and every insert ' +
              'from here fixes that number up on the way down.',
          )
          .phase('build');
        continue;
      }
      let cur: string = t.root;
      const path: string[] = [];
      for (;;) {
        path.push(cur);
        const [curLo] = span(cur);
        if (hi > maxOf(cur)) {
          t.line(3)
            .say(
              `${label(lo, hi)} ends at ${hi}, past the ${maxOf(cur)} recorded here, so this ` +
                'node now has to promise a longer reach.',
            )
            .setNodeMeta(cur, 'm', hi);
        } else {
          t.line(3)
            .say(
              `This node already promises ${maxOf(cur)}, which covers ${hi}, so the label stands.`,
            )
            .highlightNode([...path], 'path');
        }
        const side: TreeSide = lo < curLo ? 'left' : 'right';
        const next = t.child(cur, side);
        if (next === null) {
          t.line(side === 'left' ? 4 : 5)
            .say(
              `${lo} ${side === 'left' ? '<' : '≥'} ${curLo}, and that slot is empty: ` +
                `${label(lo, hi)} hangs there. The tree is ordered by start alone.`,
            )
            .setChild(cur, side, fresh);
          break;
        }
        t.line(side === 'left' ? 4 : 5)
          .say(`${lo} ${side === 'left' ? '<' : '≥'} ${curLo}, so carry on ${side}.`)
          .highlightNode([...path, next], 'path');
        cur = next;
      }
    }

    const root = t.root;
    if (root === null) return t.finish();
    t.clear();
    t.line(3)
      .say(
        `${plural(intervals.length, 'interval')} in. Every node carries m, the largest endpoint ` +
          'in its whole subtree — the root promises ' +
          `${maxOf(root)}, and no interval anywhere reaches past it.`,
      )
      .highlightNode([root], 'active');

    // ---- stabbing query ------------------------------------------------------------------
    const hits: string[] = [];
    const seenIds: string[] = [];
    const cutIds: string[] = [];
    let cutByMax = 0;
    let cutByOrder = 0;
    let skipped = 0;

    const report = (): void => {
      t.auxiliary('query', 'map', {
        point,
        hits: hits.length,
        seen: seenIds.length,
        'max cut': cutByMax,
        'order cut': cutByOrder,
        skipped,
      });
    };

    const prune = (child: string, why: 'max' | 'order', message: string): void => {
      const below = subtree(child);
      skipped += below.length;
      if (why === 'max') cutByMax += 1;
      else cutByOrder += 1;
      cutIds.push(...below);
      t.line(why === 'max' ? 12 : 13)
        .say(message)
        .highlightNode([...cutIds], 'muted');
      report();
    };

    const stab = (id: string): void => {
      const [lo, hi] = span(id);
      // Read before the miss message, because a childless node has nothing beneath it to offer.
      const left = t.left(id);
      const right = t.right(id);
      seenIds.push(id);
      t.line(10)
        .say(`Reached ${label(lo, hi)}.`)
        .highlightNode([...seenIds], 'path');
      if (lo <= point && point <= hi) {
        hits.push(id);
        t.line(11)
          .say(`${lo} ≤ ${point} ≤ ${hi}: this interval covers the point. That is one answer.`)
          .highlightNode([...hits], 'found');
      } else {
        t.line(11)
          .say(
            left === null && right === null
              ? `${label(lo, hi)} does not cover ${point}, and it is a leaf, so there is ` +
                  `nothing beneath it either.`
              : `${label(lo, hi)} does not cover ${point}, but something beneath it still might.`,
          )
          .highlightNode([...hits], 'found');
      }
      report();

      if (left !== null) {
        if (maxOf(left) >= point) {
          t.line(12)
            .say(
              `The left subtree promises an endpoint as far as ${maxOf(left)}, which reaches ` +
                `${point}, so it has to be searched.`,
            )
            .highlightNode([...seenIds], 'path');
          stab(left);
        } else {
          prune(
            left,
            'max',
            `Everything in the left subtree ends by ${maxOf(left)}, before ${point}. ` +
              `${plural(subtree(left).length, 'node')} dropped on one comparison, without ` +
              'looking at a single interval inside.',
          );
        }
      }
      if (right !== null) {
        if (point >= lo) {
          t.line(13)
            .say(`${point} is at or past ${lo}, so intervals starting later can still cover it.`)
            .highlightNode([...seenIds], 'path');
          stab(right);
        } else {
          prune(
            right,
            'order',
            `Every interval to the right starts at ${lo} or later, all past ${point}. ` +
              `${plural(subtree(right).length, 'node')} dropped by the search-tree order alone.`,
          );
        }
      }
    };

    t.clear();
    t.line(9)
      .say(
        `Now the query: which intervals cover ${point}? The walk starts at the root and each ` +
          'node makes one comparison per child before deciding whether to look inside it.',
      )
      .phase(`stab ${String(point)}`);
    t.highlightNode([], 'active');
    report();
    stab(root);

    const covering = hits.map((id) => label(...span(id)));
    t.line(11)
      .say(
        `${plural(hits.length, 'interval')} ${hits.length === 1 ? 'covers' : 'cover'} ${point}` +
          `${covering.length > 0 ? `: ${covering.join(', ')}` : ''}. ` +
          `The walk looked at ${plural(seenIds.length, 'node')} of ${t.size()} and cut ` +
          `${plural(cutByMax + cutByOrder, 'subtree')} away — ${plural(skipped, 'node')} never ` +
          `examined, ${cutByMax} of those cuts made by the maximum-endpoint label rather than ` +
          'by the ordering.',
      )
      .highlightNode([...hits], 'found');
    return t.finish();
  },
});
