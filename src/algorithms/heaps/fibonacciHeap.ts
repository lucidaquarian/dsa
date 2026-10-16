import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { Forest } from './forest';

const source = `function insert(h: Heap, key: number): Node {
  const node = { key, children: [], parent: null, mark: false };
  h.roots.push(node);                        // no comparison, no link, no walk
  if (h.min === null || key < h.min.key) h.min = node;
  return node;
}
function extractMin(h: Heap): Node {
  const min = h.min;
  for (const c of min.children) { c.parent = null; c.mark = false; h.roots.push(c); }
  h.roots = h.roots.filter((r) => r !== min);
  consolidate(h);                            // every link deferred so far is paid here
  return min;
}
function consolidate(h: Heap): void {
  const byDegree: (Node | null)[] = [];
  for (let r of h.roots) {
    while (byDegree[r.children.length]) r = link(r, take(byDegree, r.children.length));
    byDegree[r.children.length] = r;
  }
  h.min = minBy(h.roots, (r) => r.key);      // a scan of the roots, not O(1)
}
function decreaseKey(h: Heap, x: Node, key: number): void {
  x.key = key;
  if (x.parent !== null && key < x.parent.key) cut(h, x);
  if (h.min === null || key < h.min.key) h.min = x;
}
function cut(h: Heap, x: Node): void {
  const p = x.parent;
  x.parent = null; x.mark = false; h.roots.push(x);
  if (p.parent === null) return;              // a root is never marked
  if (!p.mark) { p.mark = true; return; }     // first loss: just remember it
  cut(h, p);                                  // second loss: cut the parent too
}
`;

const L = {
  newNode: 2,
  push: 3,
  minPtr: 4,
  extract: 7,
  min: 8,
  promote: 9,
  drop: 10,
  consolidateCall: 11,
  ret: 12,
  table: 15,
  walk: 16,
  linkLoop: 17,
  store: 18,
  rescan: 20,
  dec: 22,
  setKey: 23,
  cutIf: 24,
  decMin: 25,
  cutFn: 27,
  parentOf: 28,
  toRoots: 29,
  atRoot: 30,
  mark: 31,
  cascade: 32,
};

export interface FibonacciInput {
  values: number[];
}

/** The heap as plain records, so the layout can be worked out before anything is drawn. */
interface FNode {
  id: string;
  key: number;
  kids: string[];
  parent: string | null;
  mark: boolean;
}

type Heap = Map<string, FNode>;

const node = (h: Heap, id: string): FNode =>
  h.get(id) ?? { id, key: 0, kids: [], parent: null, mark: false };

function linkRoots(h: Heap, a: string, b: string): { winner: string; loser: string } {
  const aFirst = node(h, a).key <= node(h, b).key;
  const winner = aFirst ? a : b;
  const loser = aFirst ? b : a;
  node(h, winner).kids.push(loser);
  node(h, loser).parent = winner;
  node(h, loser).mark = false;
  return { winner, loser };
}

/** The degree table walk: roots of equal degree are linked until every degree appears once. */
/** The silent version, used to pick a seed. The drawn consolidation counts its own links. */
function consolidate(h: Heap, roots: readonly string[]): string[] {
  const byDegree: (string | null)[] = [];
  for (const start of roots) {
    let r = start;
    for (;;) {
      const d = node(h, r).kids.length;
      const other = byDegree[d] ?? null;
      if (other === null) {
        byDegree[d] = r;
        break;
      }
      byDegree[d] = null;
      r = linkRoots(h, other, r).winner;
    }
  }
  return byDegree.filter((r): r is string => r !== null);
}

/**
 * Links an eager binomial heap pays over `m` single-key inserts: one per carry, exactly as a
 * binary counter counts them. Computed from the definition rather than read off the consolidation,
 * because the two totals are not the same number — the consolidation links the roots the extracted
 * minimum left behind, one key fewer, and every link it makes drops one root, so reusing its own
 * count as the eager figure would only restate it.
 */
function eagerBinomialLinks(m: number): number {
  let links = 0;
  for (let i = 0; i < m; i++) for (let x = i; (x & 1) === 1; x >>= 1) links += 1;
  return links;
}

const subtreeSize = (h: Heap, id: string): number =>
  1 + node(h, id).kids.reduce((total, k) => total + subtreeSize(h, k), 0);

const depthOf = (h: Heap, id: string): number => {
  const parent = node(h, id).parent;
  return parent === null ? 0 : 1 + depthOf(h, parent);
};

/** Where the cascading cut is staged: a node with two children that is not itself a root. */
function cascadeTarget(h: Heap, roots: readonly string[]): string | null {
  const seen: string[] = [];
  const walk = (id: string): void => {
    seen.push(id);
    for (const k of node(h, id).kids) walk(k);
  };
  for (const r of roots) walk(r);
  const deep = seen.filter((id) => depthOf(h, id) >= 1 && node(h, id).kids.length >= 2);
  deep.sort(
    (a, b) => depthOf(h, b) - depthOf(h, a) || node(h, b).kids.length - node(h, a).kids.length,
  );
  return deep[0] ?? null;
}

/** Builds the heap of `values`, extracts the minimum and consolidates, all without drawing. */
function planHeap(values: readonly number[]): { heap: Heap; roots: string[]; minId: string } {
  const heap: Heap = new Map();
  const ids = values.map((key, i) => {
    const id = `f${i}`;
    heap.set(id, { id, key, kids: [], parent: null, mark: false });
    return id;
  });
  let minId = ids[0] ?? '';
  for (const id of ids) if (node(heap, id).key < node(heap, minId).key) minId = id;
  const rest = ids.filter((id) => id !== minId);
  return { heap, roots: consolidate(heap, rest), minId };
}

const SIZE = { min: 4, max: 14, default: 9 };

/**
 * Nine to twelve keys, which is what it takes for the consolidated forest to hold a tree of order
 * three — the smallest tree with a node two levels down that has two children of its own, and so
 * the smallest heap on which a second decrease-key can cascade a cut into its parent.
 */
export function generateFibonacciInput(seed: number): FibonacciInput {
  const rng = createRng(seed);
  const size = rng.int(9, 12);
  const pool = new Set<number>();
  while (pool.size < size) pool.add(rng.int(10, 99));
  return { values: rng.shuffle([...pool]) };
}

const fibonacciSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Keys, in the order they are inserted',
      size: SIZE,
      range: [10, 99],
      distinct: true,
    },
  ],
};

export const fibonacciHeap = defineAlgorithm({
  id: 'fibonacci-heap',
  name: 'Fibonacci heap',
  category: 'heap',
  structure: 'graph',
  complexity: {
    time: { best: 'O(1)', average: 'O(1) amortised, O(log n) extract', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['mergeable', 'priority-queue', 'lazy', 'amortized', 'decrease-key'],
  source: { ts: source },
  inputSchema: fibonacciSchema,
  generateInput: (seed) => generateFibonacciInput(seed),
  run(input: FibonacciInput) {
    const values = input.values.length > 0 ? input.values : [42];
    const n = values.length;
    const idOf = (i: number): string => `f${i}`;

    // Layout first: columns never change, so the spare ones the cuts need have to be counted now.
    const plan = planHeap(values);
    const target = cascadeTarget(plan.heap, plan.roots);
    const planKids = target === null ? [] : node(plan.heap, target).kids;
    const leafFirst = [...planKids].sort(
      (a, b) => subtreeSize(plan.heap, a) - subtreeSize(plan.heap, b),
    );
    const cutA = leafFirst[0] ?? null;
    const cutB = leafFirst[leafFirst.length - 1] ?? null;
    // Cut trees land in columns of their own to the right of the root list, so the tree they came
    // out of keeps its shape; between them the cuts relocate exactly the target's whole subtree.
    const spare = target === null ? 0 : subtreeSize(plan.heap, target);
    const maxDepth = Math.max(0, ...[...plan.heap.keys()].map((id) => depthOf(plan.heap, id)));
    const f = new Forest([], [], n + spare, maxDepth + 1);

    // ---- inserts: the whole point is that nothing happens ---------------------------------
    const heap: Heap = new Map();
    let minId = '';
    f.t
      .line(L.push)
      .say(
        'A Fibonacci heap inserts by dropping the new key into a root list and stopping. No tree is ' +
          'walked, no comparison is made against anything but the current minimum, and nothing is ' +
          'linked. Every insert below is one step.',
      );
    values.forEach((key, i) => {
      const id = idOf(i);
      heap.set(id, { id, key, kids: [], parent: null, mark: false });
      f.addRoot(id, String(key), i);
      if (minId === '' || key < node(heap, minId).key) {
        minId = id;
        f.point('min', minId);
      }
    });
    f.mark([minId], 'found');
    f.t
      .line(L.minPtr)
      .say(
        `${plural(n, 'key')} in, ${plural(n, 'tree')} in the root list, and not one link made. The ` +
          `minimum ${node(heap, minId).key} is known only because each insert compared itself with ` +
          'the leader, which is the cheapest bookkeeping there is.',
      )
      .auxiliary('cost', 'map', { 'links so far': 0, 'root list': n });

    // ---- extract-min: the deferred work all arrives at once --------------------------------
    f.t
      .line(L.min)
      .say(
        `Now take out ${node(heap, minId).key}. Its children — it has none, every tree is a single ` +
          'node — would join the root list, and then the bill for all those cheap inserts comes due.',
      )
      /**
       * The phases are the three stages this run is built from — extract-min, the consolidation
       * inside it, and decrease-key — because the page's whole claim is about which stage the
       * work lands in. Step by step a link made while consolidating and a cut made for a
       * decrease-key look nothing alike but tell you nothing about which bill is being paid;
       * the axis saying so is the point. The inserts need no tick: they are its left end.
       */
      .phase('extract-min');
    f.mark([], 'found');
    f.point('min', null);
    f.deleteRoot(minId);
    const order = values.map((_, i) => idOf(i)).filter((id) => id !== minId);
    heap.delete(minId);

    f.t
      .line(L.table)
      .say(
        'Consolidation walks the root list once, keeping a table with one slot per degree. A root ' +
          'whose degree is already taken is linked with the tree sitting in that slot, and the ' +
          'winner tries again one degree up. That is a binary counter, and it is the same linking a ' +
          'binomial heap does — only all of it at once, and only now.',
      )
      .auxiliary('table', 'map', {});
    // The note after the table, not with the sentence: the degree table is the picture the phase
    // is named for, and a note draws nothing, so a tick on the sentence step would scrub to a
    // step with no table at all.
    f.t.line(L.table).phase('consolidate');
    const byDegree = new Map<number, string>();
    let links = 0;
    let compares = 0;
    const tableView = (): Record<string, number> =>
      Object.fromEntries(
        [...byDegree.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([d, id]) => [`d${d}`, node(heap, id).key]),
      );
    for (const start of order) {
      let r = start;
      f.point('walk', r);
      f.t
        .line(L.walk)
        .say(`${node(heap, r).key} joins the table with degree ${node(heap, r).kids.length}.`);
      f.mark([r], 'active');
      for (;;) {
        const d = node(heap, r).kids.length;
        const other = byDegree.get(d) ?? null;
        if (other === null) {
          byDegree.set(d, r);
          f.t.line(L.store).say(`Degree ${d} was free, so ${node(heap, r).key} settles there.`);
          f.mark([], 'compare');
          break;
        }
        byDegree.delete(d);
        compares += 1;
        f.t
          .line(L.linkLoop)
          .say(
            `Degree ${d} is already taken by ${node(heap, other).key}. Two trees of ` +
              `${plural(1 << d, 'node')} cannot both stay, so link them — one comparison.`,
          );
        f.mark([r, other], 'compare');
        const { winner, loser } = linkRoots(heap, other, r);
        f.t
          .line(L.linkLoop)
          .say(
            `${node(heap, winner).key} keeps the root, ${node(heap, loser).key} goes under it, and ` +
              `the result has degree ${d + 1}.`,
          );
        f.attach(winner, loser);
        links += 1;
        r = winner;
      }
      f.t.line(L.store).auxiliary('table', 'map', tableView());
    }
    f.point('walk', null);
    f.mark([], 'active');
    f.mark([], 'compare');

    const roots = [...byDegree.entries()].sort((a, b) => a[0] - b[0]).map(([, id]) => id);
    const firstRoot = roots[0];
    if (firstRoot === undefined) {
      f.t.line(L.ret).say('That was the only key, so the heap is empty.').note('empty');
      return f.t.finish();
    }
    minId = firstRoot;
    // The first root is the incumbent, not a comparison: a scan of k roots costs k - 1, which is
    // the count the binomial heap page charges for the same scan.
    for (const r of roots.slice(1)) {
      compares += 1;
      if (node(heap, r).key < node(heap, minId).key) minId = r;
    }
    f.point('min', minId);
    f.mark([minId], 'found');
    const eager = eagerBinomialLinks(n);
    f.t
      .line(L.rescan)
      .say(
        `The root list is down to ${plural(roots.length, 'tree')} and the new minimum is ` +
          `${node(heap, minId).key}. Consolidation cost ${plural(links, 'link')} in one burst, against ` +
          `the ${plural(eager, 'link')} a binomial heap pays one carry at a time over ` +
          `the same ${plural(n, 'insert')}. It is the same binary-counter linking; this heap is ` +
          `linking the ${plural(order.length, 'root')} the minimum left behind rather than all ${n} ` +
          'keys, which is why the two totals need not match to the link. The work was not saved. It ' +
          'was moved.',
      )
      .auxiliary('cost', 'map', {
        'links at insert': 0,
        'links consolidating': links,
        'a binomial heap would pay': eager,
      });

    // ---- decrease-key, and the cascade ------------------------------------------------------
    let cuts = 0;
    let cascaded = 0;
    let marks = 0;
    let nextCol = n;
    const cutLoose = (id: string): void => {
      // The mark goes before the move: a node on its way to the root list is unmarked, and leaving
      // it red for the frames the move takes would draw a marked root, which cannot exist.
      f.mark(
        f.marked('error').filter((x) => x !== id),
        'error',
      );
      const width = subtreeSize(heap, id);
      f.detach(id, nextCol);
      nextCol += width;
      node(heap, id).parent = null;
      node(heap, id).mark = false;
      cuts += 1;
    };
    const parentOf = (id: string): string | null => node(heap, id).parent;

    if (target !== null && cutA !== null) {
      let stageMarked = false;
      const doCut = (victim: string, newKey: number): void => {
        const parent = parentOf(victim);
        f.t
          .line(L.setKey)
          .say(
            `Decrease ${node(heap, victim).key} to ${newKey}. Its parent ` +
              `${parent === null ? 'is gone' : node(heap, parent).key} is the larger key now, so heap ` +
              'order is broken here and nowhere else.',
          );
        f.mark([victim], 'compare');
        // The first cut is where the last phase starts; the second one is inside it, not a phase
        // of its own, so the note is emitted once — and after the mark rather than before it, so
        // that the tick's step shows the victim marked and every cut emits the same steps as the
        // one before it.
        if (!stageMarked) {
          stageMarked = true;
          f.t.line(L.setKey).phase('decrease-key');
        }
        node(heap, victim).key = newKey;
        f.relabel(victim, String(newKey));
        if (parent !== null) {
          node(heap, parent).kids = node(heap, parent).kids.filter((k) => k !== victim);
        }
        f.t
          .line(L.toRoots)
          .say(
            'A Fibonacci heap sifts nothing. It cuts the offending subtree out whole and drops it in ' +
              'the root list, which costs the same however deep the node was.',
          );
        cutLoose(victim);
        f.mark([], 'compare');
        let p = parent;
        while (p !== null) {
          const grand = parentOf(p);
          if (grand === null) {
            f.t
              .line(L.atRoot)
              .say(`${node(heap, p).key} is a root, and a root is never marked. Nothing follows.`);
            return;
          }
          if (!node(heap, p).mark) {
            node(heap, p).mark = true;
            marks += 1;
            f.t
              .line(L.mark)
              .say(
                `${node(heap, p).key} has now lost a child. It is marked — one bit meaning "one more ` +
                  'loss and you go too". Losing one child is allowed; losing a second is not.',
              );
            f.mark([...f.marked('error'), p], 'error');
            return;
          }
          f.t
            .line(L.cascade)
            .say(
              `${node(heap, p).key} was already marked, so this second loss cuts it out as well. That ` +
                'is the cascade: one decrease-key, two subtrees into the root list, and it is the ' +
                'cascade that keeps a cut tree from being too small for its degree.',
            );
          node(heap, grand).kids = node(heap, grand).kids.filter((k) => k !== p);
          cascaded += 1;
          cutLoose(p);
          p = grand;
        }
      };
      const smallest = Math.min(...[...heap.values()].map((x) => x.key));
      doCut(cutA, smallest - 1);
      if (cutB !== null && cutB !== cutA && parentOf(cutB) !== null) {
        doCut(cutB, smallest - 2);
      }
    }
    minId = [...heap.keys()].reduce(
      (best, id) => (node(heap, id).key < node(heap, best).key ? id : best),
      firstRoot,
    );
    f.point('min', minId);
    f.mark([minId], 'found');

    const rootCount = [...heap.values()].filter((x) => x.parent === null).length;
    f.t
      .line(L.dec)
      .say(
        `${plural(cuts, 'cut')} in all, ${cascaded} of them cascaded, and the root list is back up to ` +
          `${plural(rootCount, 'tree')}. Every one of those cuts was O(1), which is the whole claim: ` +
          'decrease-key never walks upward and never sifts. The price is that the root list grows ' +
          'again, and the next extract-min has to consolidate it again.',
      )
      .auxiliary('cost', 'map', {
        'links consolidating': links,
        cuts,
        cascaded,
        'marks set': marks,
      });
    // What each insert spent on the minimum pointer: every key but the first compared itself with
    // the leader, and that is the whole comparison cost of the n cheap inserts.
    const atInsert = Math.max(0, n - 1);
    f.t
      .line(L.consolidateCall)
      .say(
        `On ${plural(n, 'key')} none of this is faster. The linking skipped at insert was paid in ` +
          `full at the first extract — ${plural(links, 'link')} and a scan of the roots left behind, ` +
          `${plural(compares, 'comparison')} in all, on top of the ${atInsert} the inserts spent ` +
          'keeping the minimum pointer. Every node also carries a parent pointer and a mark bit, and ' +
          'the root list regrows with every cut, where a binary heap is one array and no pointers at ' +
          'all. At this size the constants decide, and they decide against the Fibonacci heap. The ' +
          'bound only repays when decrease-key runs far more often than extract-min — Dijkstra on a ' +
          'dense graph is the case it was invented for — and it is an amortised bound, so no single ' +
          'operation on screen demonstrates it.',
      )
      .auxiliary('cost', 'map', {
        'comparisons at insert': atInsert,
        'comparisons at extract': compares,
        'links consolidating': links,
        cuts,
        cascaded,
      });
    return f.t.finish();
  },
});
