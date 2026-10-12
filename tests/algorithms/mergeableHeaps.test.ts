import { describe, expect, it } from 'vitest';
import { binomialHeap } from '@/algorithms/heaps/binomialHeap';
import { fibonacciHeap } from '@/algorithms/heaps/fibonacciHeap';
import { pairingHeap } from '@/algorithms/heaps/pairingHeap';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'graph'>): GraphSnapshot => trace.snapshots.at(-1) ?? trace.initial;

interface Shape {
  roots: string[];
  kids: Map<string, string[]>;
  key: (id: string) => number;
  size: (id: string) => number;
  keys: number[];
}

/** Reads the drawn forest back out of a snapshot: parents, children, and the keys in the labels. */
function shapeOf(s: GraphSnapshot): Shape {
  const kids = new Map<string, string[]>();
  const parent = new Map<string, string>();
  for (const e of Object.values(s.edges)) {
    kids.set(e.from, [...(kids.get(e.from) ?? []), e.to]);
    parent.set(e.to, e.from);
  }
  const key = (id: string): number => Number(s.nodes[id]?.label ?? NaN);
  const size = (id: string): number =>
    1 + (kids.get(id) ?? []).reduce((total, k) => total + size(k), 0);
  const roots = Object.keys(s.nodes).filter((id) => !parent.has(id));
  return { roots, kids, key, size, keys: Object.keys(s.nodes).map(key) };
}

/** Every child's key is at least its parent's, everywhere in the forest. */
function expectHeapOrder(s: GraphSnapshot, where: string): void {
  const { roots, kids, key } = shapeOf(s);
  const walk = (id: string): void => {
    for (const k of kids.get(id) ?? []) {
      expect(key(k), `${where}: ${key(k)} under ${key(id)}`).toBeGreaterThanOrEqual(key(id));
      walk(k);
    }
  };
  for (const r of roots) walk(r);
}

/**
 * No two nodes share a spot in any frame. The three pages compute their own coordinates, and a
 * subtree that moved to a row already occupied would be drawn on top of what was there.
 */
function expectNoOverlap(trace: Trace<'graph'>, id: string): void {
  for (const [i, s] of [trace.initial, ...trace.snapshots].entries()) {
    const seen = new Set<string>();
    for (const node of Object.values(s.nodes)) {
      expect(node.pos, `${id} frame ${i}: ${node.label} has no position`).not.toBeNull();
      const at = `${node.pos?.x ?? 0},${node.pos?.y ?? 0}`;
      expect(seen.has(at), `${id} frame ${i}: two nodes at ${at}`).toBe(false);
      seen.add(at);
    }
  }
}

/** Every edge joins a node to one exactly one row lower, which is what makes the drawing a tree. */
function expectOneRowApart(trace: Trace<'graph'>, id: string): void {
  const steps = new Set<number>();
  for (const s of [trace.initial, ...trace.snapshots]) {
    for (const e of Object.values(s.edges)) {
      const from = s.nodes[e.from]?.pos;
      const to = s.nodes[e.to]?.pos;
      if (!from || !to) continue;
      expect(to.y, `${id}: child drawn above its parent`).toBeGreaterThan(from.y);
      steps.add(Number((to.y - from.y).toFixed(6)));
    }
  }
  expect(steps.size, `${id}: edges span ${steps.size} different row gaps`).toBeLessThanOrEqual(1);
}

const popcount = (n: number): number =>
  n
    .toString(2)
    .split('')
    .filter((b) => b === '1').length;

/** Where binary addition carries, worked out from the two sizes and nothing else. */
function carryRuns(a: number, b: number): number[] {
  const runs: number[] = [];
  let carry = 0;
  let run = 0;
  for (let k = 0; k < 16; k++) {
    const total = ((a >> k) & 1) + ((b >> k) & 1) + carry;
    carry = total >= 2 ? 1 : 0;
    if (carry === 1) run += 1;
    else if (run > 0) {
      runs.push(run);
      run = 0;
    }
  }
  if (run > 0) runs.push(run);
  return runs;
}

/**
 * The links an eager binomial heap pays over `m` single-key inserts, simulated as the binary
 * counter it is: the new key arrives as a tree of order 0 and carries upward for as long as its
 * slot is taken, one link per carry. Counted here from the inserts rather than lifted off the
 * page, because the page's own consolidation links one key fewer than this and every link it
 * makes drops one root — so its link count can only ever restate itself.
 */
function eagerLinks(m: number): number {
  const slots: boolean[] = [];
  let links = 0;
  for (let i = 0; i < m; i++) {
    let d = 0;
    while (slots[d] === true) {
      slots[d] = false;
      links += 1;
      d += 1;
    }
    slots[d] = true;
  }
  return links;
}

describe('Binomial heap', () => {
  it('ends as a forest of binomial trees holding every key', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = binomialHeap.generateInput(seed);
      const s = last(binomialHeap.run(input));
      const { roots, kids, size, keys } = shapeOf(s);
      const all = [...input.a, ...input.b].sort((x, y) => x - y);
      expect(
        [...keys].sort((x, y) => x - y),
        `seed ${seed}`,
      ).toEqual(all);
      // One tree per set bit of the total, and a tree of order k holds exactly 2^k nodes.
      expect(roots.length, `seed ${seed}`).toBe(popcount(all.length));
      const orders = roots.map((r) => (kids.get(r) ?? []).length);
      expect(new Set(orders).size, `seed ${seed}: repeated order`).toBe(orders.length);
      for (const r of roots) expect(size(r), `seed ${seed}`).toBe(2 ** (kids.get(r) ?? []).length);
      // A binomial tree of order k has one child of each order below it.
      const childOrders = (id: string): number[] =>
        (kids.get(id) ?? []).map((k) => (kids.get(k) ?? []).length).sort((x, y) => x - y);
      const check = (id: string): void => {
        const own = (kids.get(id) ?? []).length;
        expect(childOrders(id), `seed ${seed}`).toEqual(Array.from({ length: own }, (_, i) => i));
        for (const k of kids.get(id) ?? []) check(k);
      };
      for (const r of roots) check(r);
      expectHeapOrder(s, `binomial seed ${seed}`);
    }
  });

  it('pays one link per carry and one comparison per link, plus the scan for the minimum', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = binomialHeap.generateInput(seed);
      const s = last(binomialHeap.run(input));
      const a = input.a.length;
      const b = input.b.length;
      const cost = s.auxiliary.cost?.state as Record<string, number> | undefined;
      // Every link merges two trees into one, so the count follows from the three populations
      // alone — no part of it is read out of the page.
      const links = popcount(a) + popcount(b) - popcount(a + b);
      expect(cost?.links, `seed ${seed}`).toBe(links);
      expect(cost?.trees, `seed ${seed}`).toBe(popcount(a + b));
      expect(cost?.compares, `seed ${seed}`).toBe(links + popcount(a + b) - 1);
    }
  });

  it('marks the smallest key, and only that one, on the closing frame', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = binomialHeap.generateInput(seed);
      const s = last(binomialHeap.run(input));
      const found = s.highlights.filter((h) => h.style === 'found').flatMap((h) => h.ids);
      expect(found.length, `seed ${seed}`).toBe(1);
      expect(Number(s.nodes[found[0] ?? '']?.label), `seed ${seed}`).toBe(
        Math.min(...input.a, ...input.b),
      );
      expect(s.highlights.filter((h) => h.style === 'compare').flatMap((h) => h.ids)).toEqual([]);
    }
  });

  /** A merge with no carry chain shows the one thing the page is not about: nothing carrying. */
  it('reaches an addition that carries out of one column and into the next, on every seed', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = binomialHeap.generateInput(seed);
      const runs = carryRuns(input.a.length, input.b.length);
      expect(Math.max(0, ...runs), `seed ${seed}: no chained carry`).toBeGreaterThanOrEqual(2);
      expect(input.a.length + input.b.length, `seed ${seed}`).toBeLessThanOrEqual(14);
    }
  });

  it('draws no two nodes in the same place, joins only adjacent rows, and is deterministic', () => {
    for (let seed = 0; seed < 6; seed++) {
      const input = binomialHeap.generateInput(seed);
      const trace = binomialHeap.run(input);
      expectNoOverlap(trace, `binomial seed ${seed}`);
      expectOneRowApart(trace, `binomial seed ${seed}`);
      expect(binomialHeap.run(input)).toEqual(trace);
      expectValidLineReferences(binomialHeap, trace);
    }
    expectValidLineReferences(binomialHeap, binomialHeap.run({ a: [5], b: [3] }));
  });
});

// ---- an independent pairing heap, straight from the definition -------------------------------

interface Ref {
  key: number;
  kids: Ref[];
}
const refMerge = (a: Ref, b: Ref): Ref => {
  if (a.key <= b.key) {
    a.kids.push(b);
    return a;
  }
  b.kids.push(a);
  return b;
};
const refBuild = (values: readonly number[]): Ref | null => {
  let root: Ref | null = null;
  for (const key of values) {
    const node: Ref = { key, kids: [] };
    root = root === null ? node : refMerge(root, node);
  }
  return root;
};
const refTwoPass = (kids: Ref[], c: { n: number }): Ref | null => {
  const paired: Ref[] = [];
  for (let i = 0; i + 1 < kids.length; i += 2) {
    const a = kids[i];
    const b = kids[i + 1];
    if (a && b) {
      c.n += 1;
      paired.push(refMerge(a, b));
    }
  }
  if (kids.length % 2 === 1) {
    const odd = kids[kids.length - 1];
    if (odd) paired.push(odd);
  }
  let acc = paired.pop() ?? null;
  while (paired.length > 0) {
    const here = paired.pop();
    if (!here || !acc) break;
    c.n += 1;
    acc = refMerge(here, acc);
  }
  return acc;
};
const refOnePass = (kids: Ref[], c: { n: number }): Ref | null => {
  let acc = kids[0] ?? null;
  for (let i = 1; i < kids.length; i++) {
    const here = kids[i];
    if (!here || !acc) break;
    c.n += 1;
    acc = refMerge(acc, here);
  }
  return acc;
};
/** The first pass on its own: children paired left to right, with any odd one carried over. */
const refPairUp = (kids: Ref[]): Ref[] => {
  const paired: Ref[] = [];
  for (let i = 0; i + 1 < kids.length; i += 2) {
    const a = kids[i];
    const b = kids[i + 1];
    if (a && b) paired.push(refMerge(a, b));
  }
  if (kids.length % 2 === 1) {
    const odd = kids[kids.length - 1];
    if (odd) paired.push(odd);
  }
  return paired;
};
/** The second pass from either end, which is the only thing that differs between the two folds. */
const refFold = (paired: Ref[], from: 'right' | 'left'): Ref | null => {
  if (from === 'left') {
    let acc = paired[0] ?? null;
    for (let i = 1; i < paired.length; i++) {
      const here = paired[i];
      if (!here || !acc) break;
      acc = refMerge(acc, here);
    }
    return acc;
  }
  let acc = paired[paired.length - 1] ?? null;
  for (let i = paired.length - 2; i >= 0; i--) {
    const here = paired[i];
    if (!here || !acc) break;
    acc = refMerge(here, acc);
  }
  return acc;
};
const refDepth = (n: Ref): number => 1 + Math.max(0, ...n.kids.map(refDepth));
const refClone = (n: Ref): Ref => ({ key: n.key, kids: n.kids.map(refClone) });
const refDrain = (root: Ref, fold: (k: Ref[], c: { n: number }) => Ref | null): number => {
  const c = { n: 0 };
  let at: Ref | null = root;
  while (at !== null) at = fold(at.kids, c);
  return c.n;
};
/** The shape as nested sorted key lists, so two trees can be compared without sharing any code. */
const refShape = (n: Ref): unknown => [n.key, n.kids.map(refShape).sort()];

/** The forest as it stood just before the step that said `phrase`. */
const frameBefore = (trace: Trace<'graph'>, phrase: string): GraphSnapshot => {
  const at = trace.events.findIndex((e) => (e.message ?? '').includes(phrase));
  expect(at, `no narrated step said "${phrase}"`).toBeGreaterThan(0);
  return trace.snapshots[at - 1] ?? trace.initial;
};

/** Every drawn tree's height, keyed by the number in its root's label. */
const heightByKey = (s: GraphSnapshot): Map<number, number> => {
  const { roots, kids, key } = shapeOf(s);
  const height = (id: string): number => 1 + Math.max(0, ...(kids.get(id) ?? []).map(height));
  return new Map(roots.map((r) => [key(r), height(r)]));
};

/**
 * Measures the first pass off the drawn forest: each pair's height before it, and the paired
 * tree's height after, against the one link a merge is. Returns a line per pair whose tree came
 * out shorter than twice the taller member — the pairs that tell the two rules apart, since
 * doubling and "one level deeper" agree at height 1 and nowhere else.
 */
const expectFirstPassLinks = (values: readonly number[], where: string): string[] => {
  const trace = pairingHeap.run({ values: [...values] });
  const built = refBuild(values);
  if (!built) throw new Error('empty');
  const orphans = built.kids.map((k) => ({ key: k.key, h: refDepth(k) }));
  const before = heightByKey(frameBefore(trace, 'First pass, left to right'));
  const after = heightByKey(frameBefore(trace, 'The first pass left'));
  for (const o of orphans) expect(before.get(o.key), `${where}: orphan ${o.key}`).toBe(o.h);
  const told: string[] = [];
  for (let i = 0; i + 1 < orphans.length; i += 2) {
    const a = orphans[i];
    const b = orphans[i + 1];
    if (!a || !b) continue;
    const winner = a.key <= b.key ? a : b;
    const loser = a.key <= b.key ? b : a;
    const tallest = Math.max(a.h, b.h);
    const drawn = after.get(winner.key);
    const pair = `${where}: ${a.key} paired with ${b.key}`;
    // One link, and only the loser's root moves: the pair stands max(h_winner, h_loser + 1) deep.
    expect(drawn, pair).toBe(Math.max(winner.h, loser.h + 1));
    expect(drawn, `${pair}, over the taller member`).toBeLessThanOrEqual(tallest + 1);
    if ((drawn ?? 0) < tallest * 2) {
      told.push(`${a.key}+${b.key} came out ${String(drawn)} deep, not ${tallest * 2}`);
    }
  }
  // The halving is the rest of the sentence: k orphans leave ceil(k / 2) trees behind.
  expect(after.size, `${where}: trees the first pass left`).toBe(Math.ceil(orphans.length / 2));
  return told;
};

describe('Pairing heap', () => {
  it('leaves exactly the tree an independent two-pass fold leaves', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = pairingHeap.generateInput(seed);
      const s = last(pairingHeap.run(input));
      const built = refBuild(input.values);
      if (!built) throw new Error('empty');
      const expected = refTwoPass(built.kids, { n: 0 });
      const { roots, kids, key } = shapeOf(s);
      expect(roots.length, `seed ${seed}`).toBe(1);
      const drawn = (id: string): unknown => [key(id), (kids.get(id) ?? []).map(drawn).sort()];
      expect(JSON.stringify(drawn(roots[0] ?? '')), `seed ${seed}`).toBe(
        JSON.stringify(expected === null ? null : refShape(expected)),
      );
      expectHeapOrder(s, `pairing seed ${seed}`);
    }
  });

  it('drops exactly the minimum and keeps every other key', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = pairingHeap.generateInput(seed);
      const { keys } = shapeOf(last(pairingHeap.run(input)));
      const expected = [...input.values].sort((a, b) => a - b).slice(1);
      expect(
        [...keys].sort((a, b) => a - b),
        `seed ${seed}`,
      ).toEqual(expected);
    }
  });

  it('charges one comparison per merge, and reports both folds honestly', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = pairingHeap.generateInput(seed);
      const s = last(pairingHeap.run(input));
      const cost = s.auxiliary.cost?.state as Record<string, string | number> | undefined;
      const built = refBuild(input.values);
      if (!built) throw new Error('empty');
      const degree = built.kids.length;
      expect(cost?.inserts, `seed ${seed}`).toBe(input.values.length - 1);
      // Folding k orphans into one takes k − 1 merges however they are paired up.
      expect(cost?.['delete-min'], `seed ${seed}`).toBe(degree - 1);
      const rest = refTwoPass(refClone(built).kids, { n: 0 });
      if (!rest) throw new Error('empty rest');
      const two = refDrain(refClone(rest), refTwoPass);
      const one = refDrain(refClone(rest), refOnePass);
      expect(cost?.['drain, here'], `seed ${seed}`).toBe(`${two} v ${one}`);
    }
  });

  /**
   * The second pass was credited with the shape: folding from the right "is what keeps the
   * survivor shallow — folding left to right would thread them onto a path instead". The two
   * directions are mirror images, so neither can be the cause: each threads the trees onto a path
   * exactly when the paired keys run against it. On seed 9 the page's own right-to-left fold is
   * the deeper of the two.
   *
   * Nor is depth what the pairing buys — it adds a level per pair, and over these sixteen seeds
   * the two-pass survivor averages 3.56 levels against the one-pass sweep's 3.06. What the pairing
   * buys is width: a child row half as long, so the next delete-min folds half as many trees. The
   * single sweep never shortens the row, which is why it pays for the whole row again every time.
   */
  it('credits the pairing pass, not the fold direction, for the shape left behind', () => {
    const deeper: number[] = [];
    for (let seed = 0; seed < 16; seed++) {
      const input = pairingHeap.generateInput(seed);
      const built = refBuild(input.values);
      if (!built) throw new Error('empty');
      const right = refFold(refPairUp(refClone(built).kids), 'right');
      const left = refFold(refPairUp(refClone(built).kids), 'left');
      if (!right || !left) throw new Error('nothing to fold');
      // Both directions hand back the same key; only the shape behind it differs.
      expect(right.key, `seed ${seed}`).toBe(left.key);
      if (refDepth(right) > refDepth(left)) deeper.push(seed);
      const said = pairingHeap
        .run(input)
        .events.flatMap((e) => (e.message === undefined ? [] : [e.message]));
      const secondPass = said.find((m) => m.includes('Second pass')) ?? '';
      // The attribution has to be the halved row, not the depth: the pairing adds a level per
      // pair, so crediting it with a shallow survivor is the same mistake one step along.
      expect(secondPass, `seed ${seed}`).toContain('a child row half as long');
      expect(secondPass, `seed ${seed}`).not.toMatch(/shallow/i);
    }
    // Were the direction what kept the survivor shallow, the fold the page performs could never be
    // the deeper of the two on an input the reader can load.
    expect(deeper, 'no seed where folding from the right leaves the deeper survivor').toContain(9);
  });

  /**
   * The page's claim about the two folds is a claim about long runs, so the number it puts on
   * screen for the long run has to be the real one — and it is the number a mutation to either
   * fold moves, since at nine keys the two are a coin toss.
   */
  it('reports a long run where the two-pass fold really is cheaper', () => {
    const s = last(pairingHeap.run(pairingHeap.generateInput(1)));
    const cost = s.auxiliary.cost?.state as Record<string, string> | undefined;
    const long = Object.entries(cost ?? {}).find(([k]) => k.startsWith('drain, 1'));
    const [two, one] = (long?.[1] ?? '').split(' v ').map(Number);
    expect(two).toBeGreaterThan(0);
    expect(one).toBeGreaterThan((two ?? 0) * 2);
  });

  it('reaches a delete-min with enough orphans for both passes to do something', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = pairingHeap.generateInput(seed);
      const built = refBuild(input.values);
      // Two pairings in the first pass and two folds in the second need at least five orphans.
      expect(built?.kids.length ?? 0, `seed ${seed}`).toBeGreaterThanOrEqual(5);
    }
  });

  /**
   * The first pass was credited with "every pair becomes one tree of twice the height". A merge is
   * a single link — the loser's root is pushed onto the winner's child list and nothing else moves
   * — so the pair stands exactly max(h_winner, h_loser + 1) deep, never more than one level over
   * the taller of the two. Doubling and "one deeper" say the same thing at height 1 and nowhere
   * else, and height 1 is all any seed reaches: generatePairingInput puts the smallest key first,
   * so the heap built by insertion is a flat star and every orphan is a leaf. These values are
   * hand-made to break the tie — the delete-min leaves a four-level tree beside two leaves, where
   * the two rules differ by a factor of two.
   */
  it('bounds a paired tree one level over the taller member, not at twice its height', () => {
    const values = [40, 50, 30, 60, 20, 70, 10, 80, 15];
    const built = refBuild(values);
    const orphanHeights = (built?.kids ?? []).map(refDepth);
    // Without a tall orphan the input proves nothing: 1 doubled and 1 plus one are both 2.
    expect(Math.max(0, ...orphanHeights), 'hand-made input is a star after all').toBeGreaterThan(1);
    const told = expectFirstPassLinks(values, 'pairing-heap');
    expect(told, 'no pair where doubling and one-deeper differ').not.toEqual([]);

    const pass1 =
      pairingHeap
        .run({ values })
        .events.flatMap((e) => (e.message === undefined ? [] : [e.message]))
        .find((m) => m.includes('First pass, left to right')) ?? '';
    // The sentence has to state the rule the measurement above supports, and not the one it
    // refutes: the pairing buys a row half as long, not a tree twice as tall.
    expect(pass1, `pairing-heap first pass: ${told.join('; ')}`).not.toMatch(
      /twice the height|doubl/i,
    );
    expect(pass1, 'pairing-heap: the bound the drawn forest keeps').toContain(
      'deeper by at most one',
    );
  });

  /**
   * The same bound over a spread of shapes, since the input above is one. The generator cannot
   * supply them — smallest key first means a star of leaves — so the smallest key slides into the
   * middle instead, which keeps the input legal (nine distinct keys in 10..99) and leaves the root
   * holding one tall tree beside a row of leaves.
   */
  it('never lets one link add two levels, on inputs where doubling would', () => {
    const told: string[] = [];
    for (let seed = 0; seed < 16; seed++) {
      const values = [...pairingHeap.generateInput(seed).values];
      const smallest = values.shift() ?? 0;
      values.splice(4, 0, smallest);
      told.push(...expectFirstPassLinks(values, `pairing-heap seed ${seed}`));
    }
    expect(told.length, 'no pair anywhere where doubling and one-deeper differ').toBeGreaterThan(0);
  });

  it('draws no two nodes in the same place, joins only adjacent rows, and is deterministic', () => {
    for (let seed = 0; seed < 6; seed++) {
      const input = pairingHeap.generateInput(seed);
      const trace = pairingHeap.run(input);
      expectNoOverlap(trace, `pairing seed ${seed}`);
      expectOneRowApart(trace, `pairing seed ${seed}`);
      expect(pairingHeap.run(input)).toEqual(trace);
      expectValidLineReferences(pairingHeap, trace);
    }
    expectValidLineReferences(pairingHeap, pairingHeap.run({ values: [7] }));
    expectValidLineReferences(pairingHeap, pairingHeap.run({ values: [7, 3] }));
  });
});

describe('Fibonacci heap', () => {
  it('consolidates into one tree per set bit, each of them binomial', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = fibonacciHeap.generateInput(seed);
      const trace = fibonacciHeap.run(input);
      // The frame just before the first decrease-key: the consolidated forest.
      const at = trace.events.findIndex((e) => e.line === 22 || e.line === 23);
      const s = trace.snapshots[at - 1] ?? last(trace);
      const { roots, kids, size } = shapeOf(s);
      const m = input.values.length - 1;
      expect(roots.length, `seed ${seed}`).toBe(popcount(m));
      const orders = roots.map((r) => (kids.get(r) ?? []).length);
      expect(new Set(orders).size, `seed ${seed}: two roots of one degree`).toBe(orders.length);
      // Every tree grew from singletons by linking equal degrees, so it is a binomial tree.
      for (const r of roots) expect(size(r), `seed ${seed}`).toBe(2 ** (kids.get(r) ?? []).length);
      expectHeapOrder(s, `fibonacci seed ${seed}`);
    }
  });

  it('does no linking at insert and exactly the deferred amount at the first extract', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = fibonacciHeap.generateInput(seed);
      const s = last(fibonacciHeap.run(input));
      const cost = s.auxiliary.cost?.state as Record<string, number> | undefined;
      const m = input.values.length - 1;
      // Consolidating m singletons leaves one tree per set bit, and every link removes one tree.
      expect(cost?.['links consolidating'], `seed ${seed}`).toBe(m - popcount(m));
    }
  });

  /**
   * The "a binomial heap would pay" entry was `order.length - roots.length`, and since every link
   * drops exactly one root that expression is the page's own link count written a second way: the
   * figure the burst was held up against was the burst. The sentence read off it, calling the
   * consolidation "exactly what a binomial heap would have paid" over those n inserts. The two
   * totals coincide only when n is odd — this consolidation links the n - 1 roots the extracted
   * minimum left behind, not all n keys — so on any even-n seed the eager cost is the larger of
   * the two and the claim of exactness is false.
   */
  it('weighs its burst against an eager cost counted from the inserts, not against itself', () => {
    /** Both figures on the consolidation-cost frame, against a count made here. */
    const expectEagerFigure = (input: { values: number[] }, where: string): void => {
      const trace = fibonacciHeap.run(input);
      const n = input.values.length;
      const m = n - 1; // the singletons left in the root list once the minimum is out
      // Consolidating m singletons leaves one tree per set bit, and every link drops one tree.
      const links = m - popcount(m);
      const eager = eagerLinks(n);
      // Linking m roots can never cost more than carrying n keys in one at a time, which is what
      // makes the comparison worth printing: the burst is the cheaper side or the sides are equal.
      expect(eager, where).toBeGreaterThanOrEqual(links);
      const said = trace.events.flatMap((e, i) =>
        (e.message ?? '').includes('Consolidation cost') ? [[i, e.message ?? ''] as const] : [],
      );
      expect(said.length, `${where}: no consolidation-cost sentence`).toBeGreaterThan(0);
      for (const [i, message] of said) {
        const cost = trace.snapshots[i]?.auxiliary.cost?.state as
          Record<string, number> | undefined;
        expect(cost?.['a binomial heap would pay'], where).toBe(eager);
        expect(cost?.['links consolidating'], where).toBe(links);
        // Both totals have to reach the sentence, and nothing in it may call them one number.
        expect(message, where).toContain(String(links));
        expect(message, where).toContain(String(eager));
        expect(message, `${where}: ${message}`).not.toMatch(/exactly/i);
      }
    };

    const wider: number[] = [];
    for (let seed = 0; seed < 16; seed++) {
      const input = fibonacciHeap.generateInput(seed);
      expectEagerFigure(input, `fibonacci seed ${seed}`);
      const n = input.values.length;
      if (eagerLinks(n) > n - 1 - popcount(n - 1)) wider.push(seed);
    }
    // Were every seed an odd n the two counts would agree by accident and nothing above would
    // tell an independent figure from a restated one. Seeds 0, 4, 12 and 14 draw them apart.
    expect(wider, 'no seed where the eager cost exceeds the burst').toContain(4);
    // And a hand-made input where the gap is wide: four keys, one link in the burst against three
    // carries paid one insert at a time.
    expectEagerFigure({ values: [5, 1, 9, 3] }, 'fibonacci [5, 1, 9, 3]');
  });

  /**
   * The closing sentence said a plain binary heap "would have finished in fewer comparisons than
   * the 8 spent here" — and that count was the links plus one per root in the final scan, which on
   * this workload comes to n - 1 whatever the keys are. No structure finds the minimum of n keys in
   * fewer than n - 1 comparisons, so the claim was impossible; it also undercounted the page's own
   * cost, since the comparison each insert makes against the leader was never in the total.
   */
  it('reports the comparisons it really makes, and claims no rival below the n - 1 floor', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = fibonacciHeap.generateInput(seed);
      const trace = fibonacciHeap.run(input);
      const n = input.values.length;
      const m = n - 1; // the singletons left in the root list once the minimum is out
      const cost = last(trace).auxiliary.cost?.state as Record<string, number> | undefined;
      // Recounted from the populations alone: every link drops one tree, and a scan of k roots
      // costs k - 1 comparisons because the first root is the incumbent, not a candidate.
      const links = m - popcount(m);
      const scan = popcount(m) - 1;
      expect(cost?.['comparisons at extract'], `seed ${seed}`).toBe(links + scan);
      expect(cost?.['comparisons at insert'], `seed ${seed}`).toBe(n - 1);
      for (const said of trace.events.flatMap((e) =>
        e.message === undefined ? [] : [e.message],
      )) {
        expect(
          /binary heap[^.]*fewer comparison|fewer comparison[^.]*binary heap/.test(said),
          `seed ${seed}: ${said}`,
        ).toBe(false);
        // A sentence may put another structure ahead, but not below the floor for finding a
        // minimum of n keys — which is where every count this page can print already sits.
        const beaten = /fewer comparisons than the (\d+)/.exec(said);
        expect(Number(beaten?.[1] ?? Infinity), `seed ${seed}: ${said}`).toBeGreaterThan(n - 1);
      }
    }
  });

  it('cascades a cut on every seed, and never marks a root', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = fibonacciHeap.generateInput(seed);
      const trace = fibonacciHeap.run(input);
      const s = last(trace);
      const cost = s.auxiliary.cost?.state as Record<string, number> | undefined;
      expect(cost?.cuts, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect(cost?.cascaded, `seed ${seed}`).toBeGreaterThanOrEqual(1);
      // A marked node is drawn in the error style; roots are never marked.
      for (const frame of trace.snapshots) {
        const marked = frame.highlights.filter((h) => h.style === 'error').flatMap((h) => h.ids);
        const parented = new Set(Object.values(frame.edges).map((e) => e.to));
        for (const id of marked) {
          expect(parented.has(id), `seed ${seed}: a root is marked`).toBe(true);
        }
      }
    }
  });

  it('keeps heap order and every key after the cuts, with the two decreased keys smallest', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = fibonacciHeap.generateInput(seed);
      const s = last(fibonacciHeap.run(input));
      expectHeapOrder(s, `fibonacci seed ${seed}`);
      const { keys } = shapeOf(s);
      const original = [...input.values].sort((a, b) => a - b);
      const smallest = original[1] ?? 0; // the minimum was extracted first
      const sorted = [...keys].sort((a, b) => a - b);
      expect(keys.length, `seed ${seed}`).toBe(input.values.length - 1);
      // Two keys were decreased below everything else; the rest are untouched.
      expect(sorted.slice(0, 2), `seed ${seed}`).toEqual([smallest - 2, smallest - 1]);
      const untouched = sorted.slice(2);
      const expected = original.slice(1).filter((v) => untouched.includes(v));
      expect(untouched.length, `seed ${seed}`).toBe(input.values.length - 3);
      expect(expected.length, `seed ${seed}`).toBe(untouched.length);
    }
  });

  it('marks the smallest key on the closing frame', () => {
    for (let seed = 0; seed < 16; seed++) {
      const s = last(fibonacciHeap.run(fibonacciHeap.generateInput(seed)));
      const found = s.highlights.filter((h) => h.style === 'found').flatMap((h) => h.ids);
      const { keys } = shapeOf(s);
      expect(found.length, `seed ${seed}`).toBe(1);
      expect(Number(s.nodes[found[0] ?? '']?.label), `seed ${seed}`).toBe(Math.min(...keys));
    }
  });

  it('draws no two nodes in the same place, joins only adjacent rows, and is deterministic', () => {
    for (let seed = 0; seed < 6; seed++) {
      const input = fibonacciHeap.generateInput(seed);
      const trace = fibonacciHeap.run(input);
      expectNoOverlap(trace, `fibonacci seed ${seed}`);
      expectOneRowApart(trace, `fibonacci seed ${seed}`);
      expect(fibonacciHeap.run(input)).toEqual(trace);
      expectValidLineReferences(fibonacciHeap, trace);
    }
    expectValidLineReferences(fibonacciHeap, fibonacciHeap.run({ values: [7] }));
    expectValidLineReferences(fibonacciHeap, fibonacciHeap.run({ values: [7, 3, 9, 1] }));
  });
});
