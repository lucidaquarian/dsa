import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { Forest, type Placed } from './forest';

const source = `function union(a: Tree[], b: Tree[]): Tree[] {
  const out: Tree[] = [];
  let carry: Tree | null = null;
  for (let k = 0; k <= maxOrder; k++) {
    const here = [a[k], b[k], carry].filter(Boolean);
    carry = null;
    if (here.length === 1) out[k] = here[0];
    if (here.length === 3) out[k] = here[2];
    if (here.length >= 2) carry = link(here[0], here[1]);
  }
  return out;
}
function link(x: Tree, y: Tree): Tree {
  if (x.key <= y.key) { x.kids.push(y); x.order++; return x; }
  y.kids.push(x); y.order++; return y;
}
function findMin(out: Tree[]): Tree {
  let best = null;
  for (const t of out) if (t && (!best || t.key < best.key)) best = t;
  return best;
}
`;

const L = {
  union: 1,
  out: 2,
  carry: 3,
  order: 4,
  here: 5,
  reset: 6,
  single: 7,
  three: 8,
  link: 9,
  done: 11,
  linkFn: 13,
  xWins: 14,
  yWins: 15,
  findMin: 17,
  best: 18,
  scan: 19,
  result: 20,
};

export interface BinomialInput {
  a: number[];
  b: number[];
}

/** One binomial tree: `order` k means 2^k nodes, and the children were attached in order 0, 1, ... k−1. */
interface Tree {
  order: number;
  root: string;
  kids: Tree[];
}

/** Trees by order: `slots[k]` is the one tree of order k, or nothing. */
type Slots = (Tree | null)[];

const singleton = (root: string): Tree => ({ order: 0, root, kids: [] });

/** The smaller key keeps the root; the other tree becomes its newest child. */
function linkTrees(
  x: Tree,
  y: Tree,
  key: ReadonlyMap<string, number>,
): { winner: Tree; loser: Tree } {
  const xFirst = (key.get(x.root) ?? 0) <= (key.get(y.root) ?? 0);
  const winner = xFirst ? x : y;
  const loser = xFirst ? y : x;
  winner.kids.push(loser);
  winner.order += 1;
  return { winner, loser };
}

/** Repeated insertion, which is a binary counter: this is how each input heap is built. */
function buildSlots(ids: readonly string[], key: ReadonlyMap<string, number>): Slots {
  const slots: Slots = [];
  for (const id of ids) {
    let carry: Tree | null = singleton(id);
    let k = 0;
    while (carry !== null) {
      const here = slots[k] ?? null;
      if (here === null) {
        slots[k] = carry;
        carry = null;
      } else {
        slots[k] = null;
        carry = linkTrees(here, carry, key).winner;
        k += 1;
      }
    }
  }
  return slots;
}

/** The union of two heaps, order by order, exactly as the traced run performs it. */
function unionSlots(a: Slots, b: Slots, key: ReadonlyMap<string, number>): Slots {
  const out: Slots = [];
  let carry: Tree | null = null;
  const top = Math.max(a.length, b.length) + 1;
  for (let k = 0; k <= top; k++) {
    const here: Tree[] = [a[k] ?? null, b[k] ?? null, carry].filter((t): t is Tree => t !== null);
    carry = null;
    const first = here[0];
    const second = here[1];
    const third = here[2];
    if (here.length === 1 && first) out[k] = first;
    if (here.length === 3 && third) out[k] = third;
    if (here.length >= 2 && first && second) carry = linkTrees(first, second, key).winner;
  }
  return out;
}

const trees = (slots: Slots): Tree[] =>
  slots.filter((t): t is Tree => t !== null && t !== undefined);

/**
 * Columns for every node, worked out from the shape the forest ends in.
 *
 * A binomial tree of order k is two trees of order k−1 joined by one edge, so it fills a block of
 * 2^k columns: the winner's half on the left, the loser's half on the right. Every tree that ever
 * existed during the union is one of those blocks, so a node's column is the same before and after
 * every link — only its row changes.
 */
function assignColumns(tree: Tree, col0: number, out: Map<string, number>): void {
  const last = tree.kids[tree.kids.length - 1];
  if (last === undefined) {
    out.set(tree.root, col0);
    return;
  }
  const rest: Tree = { order: tree.order - 1, root: tree.root, kids: tree.kids.slice(0, -1) };
  assignColumns(rest, col0, out);
  assignColumns(last, col0 + (1 << (tree.order - 1)), out);
}

function assignRows(tree: Tree, row: number, out: Map<string, number>): void {
  out.set(tree.root, row);
  for (const kid of tree.kids) assignRows(kid, row + 1, out);
}

const binary = (n: number): string => n.toString(2);

/** Sizes whose binary addition carries out of one column and straight into the next. */
const SIZES: readonly (readonly [number, number])[] = [
  [5, 3],
  [3, 5],
  [7, 3],
  [3, 7],
  [7, 5],
  [5, 7],
  [6, 3],
  [3, 6],
  [6, 6],
];

export function generateBinomialInput(seed: number): BinomialInput {
  const rng = createRng(seed);
  const pair = SIZES[rng.int(0, SIZES.length - 1)] ?? SIZES[0] ?? [5, 3];
  const pool = new Set<number>();
  while (pool.size < pair[0] + pair[1]) pool.add(rng.int(10, 99));
  const values = [...pool];
  return { a: values.slice(0, pair[0]), b: values.slice(pair[0]) };
}

const binomialSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'a',
      label: 'First heap',
      size: { min: 1, max: 8, default: 5 },
      range: [10, 99],
      distinct: true,
    },
    {
      kind: 'intArray',
      key: 'b',
      label: 'Second heap',
      size: { min: 1, max: 8, default: 3 },
      range: [10, 99],
      distinct: true,
    },
  ],
};

const A_STYLE = 'active';
const B_STYLE = 'visited';

export const binomialHeap = defineAlgorithm({
  id: 'binomial-heap',
  name: 'Binomial heap',
  category: 'heap',
  structure: 'graph',
  complexity: {
    time: { best: 'O(1)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(n)',
  },
  tags: ['mergeable', 'priority-queue', 'forest', 'binary-counter'],
  source: { ts: source },
  inputSchema: binomialSchema,
  generateInput: (seed) => generateBinomialInput(seed),
  run(input: BinomialInput) {
    const key = new Map<string, number>();
    const aIds = input.a.map((v, i) => {
      const id = `a${i}`;
      key.set(id, v);
      return id;
    });
    const bIds = input.b.map((v, i) => {
      const id = `b${i}`;
      key.set(id, v);
      return id;
    });
    const label = (id: string): string => String(key.get(id) ?? 0);

    // Layout first, from a silent run of the same union: a node keeps its column for the whole
    // run, so the columns have to come from the shape the forest ends in.
    const finalSlots = unionSlots(buildSlots(aIds, key), buildSlots(bIds, key), key);
    const col = new Map<string, number>();
    let cursor = 0;
    const finalTrees = trees(finalSlots).sort((x, y) => y.order - x.order);
    for (const tree of finalTrees) {
      assignColumns(tree, cursor, col);
      cursor += (1 << tree.order) + 1;
    }
    const columns = Math.max(1, cursor - 1);
    const depth = Math.max(...finalTrees.map((t) => t.order), 0);

    // Now build the two input heaps again, fresh, and trace the union over them.
    const slotsA = buildSlots(aIds, key);
    const slotsB = buildSlots(bIds, key);
    const row = new Map<string, number>();
    const edges: [string, string][] = [];
    const collect = (tree: Tree): void => {
      for (const kid of tree.kids) {
        edges.push([tree.root, kid.root]);
        collect(kid);
      }
    };
    for (const tree of [...trees(slotsA), ...trees(slotsB)]) {
      assignRows(tree, 0, row);
      collect(tree);
    }
    const placed: Placed[] = [...aIds, ...bIds].map((id) => ({
      id,
      label: label(id),
      col: col.get(id) ?? 0,
      row: row.get(id) ?? 0,
    }));
    const f = new Forest(placed, edges, columns, depth + 1);

    const sizeA = input.a.length;
    const sizeB = input.b.length;
    const total = sizeA + sizeB;
    const sumBits: string[] = [];
    const showSum = (): string => (sumBits.length === 0 ? '?' : [...sumBits].reverse().join(''));
    const addition = (): Record<string, string> => ({
      A: binary(sizeA),
      B: binary(sizeB),
      sum: showSum(),
    });

    f.t
      .line(L.union)
      .say(
        `Two binomial heaps. A holds ${plural(sizeA, 'key')} in ${plural(trees(slotsA).length, 'tree')}, ` +
          `B holds ${plural(sizeB, 'key')} in ${plural(trees(slotsB).length, 'tree')}, and a tree of order k ` +
          `holds exactly 2^k of them. Written in binary that is ${binary(sizeA)} and ${binary(sizeB)}: ` +
          'a heap of n keys is n in binary, one tree per set bit. Merging the two is that addition.',
      );
    f.mark(aIds, A_STYLE);
    f.mark(bIds, B_STYLE);
    f.t.line(L.out).auxiliary('addition', 'map', addition());

    let links = 0;
    let compares = 0;
    let carry: Tree | null = null;
    const out: Slots = [];
    const bits = binary(total).length;
    /**
     * One pass of this loop is one digit of the addition, and that is the phase the axis labels:
     * the run is a binary counter walked from the ones column up, so "order 2" says which column
     * is being added and how big the trees in it are, which the step number cannot.
     *
     * In each of the four branches the note comes after the `addition` panel rather than with the
     * sentence that announces the digit. A note draws nothing, so a tick on the sentence step
     * would show the column the sentence has just decided still unwritten — "the sum bit is 0"
     * over a sum reading one digit short. The note's own step carries no sentence and the band
     * walks back to the one above it, which is that sentence.
     */
    for (let k = 0; k < bits; k++) {
      const fromA = slotsA[k] ?? null;
      const fromB = slotsB[k] ?? null;
      const here: Tree[] = [fromA, fromB, carry].filter((t): t is Tree => t !== null);
      f.point('A', fromA ? fromA.root : null);
      f.point('B', fromB ? fromB.root : null);
      f.point('carry', carry ? carry.root : null);
      carry = null;
      const width = 1 << k;
      const first = here[0];
      const second = here[1];
      const third = here[2];
      if (here.length === 0) {
        sumBits.push('0');
        f.t
          .line(L.here)
          .say(
            `Order ${k}: neither heap has a tree of ${plural(width, 'node')} and nothing was carried ` +
              'in, so the sum bit is 0.',
          )
          .auxiliary('addition', 'map', addition());
        f.t.line(L.here).phase(`order ${String(k)}`);
        continue;
      }
      if (here.length === 1 && first) {
        out[k] = first;
        sumBits.push('1');
        f.t
          .line(L.single)
          .say(
            `Order ${k}: exactly one tree of ${plural(width, 'node')} turns up, so it goes straight into ` +
              'the answer. The sum bit is 1 and nothing is carried.',
          )
          .auxiliary('addition', 'map', addition());
        f.t.line(L.single).phase(`order ${String(k)}`);
      }
      if (here.length === 2) {
        sumBits.push('0');
        f.t
          .line(L.here)
          .say(
            `Order ${k}: two trees of ${plural(width, 'node')}. 1 + 1 is 0 carry 1, so the sum bit is 0 ` +
              'and the pair is linked into one tree of the next order up.',
          )
          .auxiliary('addition', 'map', addition());
        f.t.line(L.here).phase(`order ${String(k)}`);
      }
      if (here.length === 3 && third) {
        out[k] = third;
        sumBits.push('1');
        f.t
          .line(L.three)
          .say(
            `Order ${k}: three trees of ${plural(width, 'node')} — one from each heap and one carried ` +
              'in. 1 + 1 + 1 is 1 carry 1: the carried tree becomes the sum bit and the other two link.',
          )
          .auxiliary('addition', 'map', addition());
        f.t.line(L.three).phase(`order ${String(k)}`);
      }
      if (here.length >= 2 && first && second) {
        f.t
          .line(L.link)
          .say(
            `Which root keeps the tree? ${label(first.root)} against ${label(second.root)} — one ` +
              'comparison, and the smaller key keeps it.',
          );
        f.mark([first.root, second.root], 'compare');
        compares += 1;
        const { winner, loser } = linkTrees(first, second, key);
        f.t
          .line(winner === first ? L.xWins : L.yWins)
          .say(
            `${label(winner.root)} is the smaller, so ${label(loser.root)} and everything under it ` +
              `becomes its child. That is one tree of ${plural(2 * width, 'node')}, carried into order ` +
              `${k + 1}.`,
          );
        f.attach(winner.root, loser.root);
        links += 1;
        f.mark([], 'compare');
        carry = winner;
      }
    }
    f.point('A', null);
    f.point('B', null);
    f.point('carry', null);

    const finished = trees(out).sort((x, y) => y.order - x.order);
    f.t
      .line(L.done)
      .say(
        `${binary(sizeA)} + ${binary(sizeB)} = ${binary(total)}. The merged heap holds ` +
          `${plural(total, 'key')} in ${plural(finished.length, 'tree')}, one per set bit, and it cost ` +
          `${plural(links, 'link')} — one per carry in that addition. No key was compared with any key ` +
          'below a root, and nothing was copied.',
      )
      .auxiliary('addition', 'map', addition());

    // Finding the minimum is a scan of the roots, which is why it costs a logarithm and not O(1).
    const roots = finished.map((t) => t.root);
    let best: string | null = null;
    f.t
      .line(L.findMin)
      .say('The smallest key is a root — but which root? The heap does not track it.')
      // The last phase, and the one the page is making a point about: the merge is over and this
      // is a plain scan, which is why the minimum costs a logarithm here and nothing on a binary
      // heap.
      .phase('root scan');
    for (const root of roots) {
      f.point('scan', root);
      if (best === null) {
        best = root;
        f.t.line(L.best).say(`${label(root)} is the first root seen, so it leads for now.`);
        f.mark([best], 'found');
        continue;
      }
      compares += 1;
      f.t.line(L.scan).say(`Is ${label(root)} smaller than ${label(best)}?`);
      f.mark([root, best], 'compare');
      if ((key.get(root) ?? 0) < (key.get(best) ?? 0)) best = root;
      f.mark([best], 'found');
      f.mark([], 'compare');
    }
    f.point('scan', null);
    const minKey = best === null ? 0 : (key.get(best) ?? 0);
    f.t
      .line(L.result)
      .say(
        `${minKey} is the smallest key in the merged heap. That scan cost ` +
          `${plural(Math.max(0, roots.length - 1), 'comparison')}, because a binomial heap keeps its ` +
          `minimum somewhere in a root list of ${plural(roots.length, 'tree')} rather than at one fixed ` +
          `place. The merge and the scan together cost ${plural(compares, 'comparison')} on ` +
          `${plural(total, 'key')}.`,
      )
      .auxiliary('cost', 'map', { links, compares, trees: finished.length });
    return f.t.finish();
  },
});
