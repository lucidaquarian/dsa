import { createRng } from '@/engine/random';
import type { InputField, InputSchema } from '@/engine/registry';

/**
 * Input shapes and generators for the four tree-variant pages. The generators do more than
 * draw numbers: each one searches deterministically for an input that reaches the case its
 * page exists to show — a stack that pops more than once, a query point that lets the
 * augmentation prune, a game tree alpha-beta can actually cut. A default input that misses
 * that case draws a correct picture of nothing in particular.
 */

// ---- Cartesian tree ---------------------------------------------------------------------

export interface CartesianInput {
  values: number[];
}

export const cartesianSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Sequence (order is the in-order walk)',
      size: { min: 3, max: 12, default: 8 },
      range: [1, 99],
      distinct: true,
    },
  ],
};

/**
 * The most any single step pops. A sequence where no step ever pops twice never shows the
 * amortised argument the page is about.
 */
function maxPops(values: readonly number[]): number {
  const stack: number[] = [];
  let most = 0;
  for (const x of values) {
    let pops = 0;
    while (stack.length > 0 && (stack[stack.length - 1] ?? 0) < x) {
      stack.pop();
      pops += 1;
    }
    most = Math.max(most, pops);
    stack.push(x);
  }
  return most;
}

/**
 * Height of the Cartesian tree, taken from the definition rather than from a build: the
 * largest value is the root and it splits the sequence in two. A near-chain is a correct
 * tree and a useless picture, so the generator refuses one.
 */
function cartesianHeight(values: readonly number[], lo: number, hi: number): number {
  if (lo > hi) return 0;
  let top = lo;
  for (let i = lo + 1; i <= hi; i++) {
    if ((values[i] ?? 0) > (values[top] ?? 0)) top = i;
  }
  return 1 + Math.max(cartesianHeight(values, lo, top - 1), cartesianHeight(values, top + 1, hi));
}

export function generateCartesianInput(seed: number, size = 8): CartesianInput {
  const rng = createRng(seed ^ 0xca27);
  const pool = Array.from({ length: 99 }, (_, i) => i + 1);
  let first: number[] = rng.shuffle(pool).slice(0, size);
  for (let attempt = 0; attempt < 60; attempt++) {
    const values = attempt === 0 ? first : rng.shuffle(pool).slice(0, size);
    if (attempt === 0) first = values;
    // At least one step that pops twice, over a tree shallow enough to read.
    if (
      maxPops(values) >= 2 &&
      cartesianHeight(values, 0, size - 1) <= Math.ceil(Math.log2(size)) + 2
    ) {
      return { values };
    }
  }
  return { values: first };
}

// ---- Interval tree ----------------------------------------------------------------------

export interface IntervalTreeInput {
  starts: number[];
  lengths: number[];
  point: number;
}

const startsField: InputField = {
  kind: 'intArray',
  key: 'starts',
  label: 'Interval starts',
  size: { min: 4, max: 10, default: 7 },
  range: [1, 24],
  distinct: true,
};

const lengthsField: InputField = {
  kind: 'intArray',
  key: 'lengths',
  label: 'Interval lengths',
  size: { min: 4, max: 10, default: 7 },
  range: [2, 8],
};

export const intervalTreeSchema: InputSchema = {
  fields: [
    startsField,
    lengthsField,
    { kind: 'int', key: 'point', label: 'Stabbing query at', range: [1, 32], default: 14 },
  ],
};

/** The intervals an input describes, as `[lo, hi]` pairs. Extra starts or lengths are ignored. */
export function intervalsOf(input: IntervalTreeInput): [number, number][] {
  const n = Math.min(input.starts.length, input.lengths.length);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const lo = input.starts[i] ?? 1;
    const hi = lo + Math.max(1, input.lengths[i] ?? 1);
    out.push([lo, hi]);
  }
  return out;
}

export function generateIntervalTreeInput(seed: number, size = 7): IntervalTreeInput {
  const rng = createRng(seed ^ 0x1e7a);
  const pool = Array.from({ length: 24 }, (_, i) => i + 1);
  const starts = rng.shuffle(pool).slice(0, size);
  const lengths = starts.map(() => rng.int(2, 8));
  const intervals = intervalsOf({ starts, lengths, point: 1 });
  /**
   * The query point is chosen rather than drawn: as late as possible, so that intervals
   * finishing before it leave subtrees the maximum-endpoint label can throw away, and covered
   * by two intervals where that is possible. A point nobody covers would show the pruning
   * with no answer to contrast it against.
   */
  let point = 1;
  let best = -1;
  for (let p = 1; p <= 32; p++) {
    const hits = intervals.filter(([lo, hi]) => lo <= p && p <= hi).length;
    if (hits === 0) continue;
    const finished = intervals.filter(([, hi]) => hi < p).length;
    // Two overlapping answers first, then as many finished intervals as possible: a query
    // with a single answer never shows that the walk keeps going after finding one.
    const score = (hits >= 2 ? 100 : 0) + finished;
    if (score > best) {
      best = score;
      point = p;
    }
  }
  return { starts, lengths, point };
}

// ---- Merge sort tree --------------------------------------------------------------------

export interface MergeSortTreeInput {
  values: number[];
  from: number;
  to: number;
  threshold: number;
}

const MST_SIZE = { min: 4, max: 12, default: 8 };

export const mergeSortTreeSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: MST_SIZE,
      range: [1, 99],
    },
    {
      kind: 'int',
      key: 'from',
      label: 'Query from index',
      range: [0, MST_SIZE.max - 1],
      default: 1,
    },
    { kind: 'int', key: 'to', label: 'Query to index', range: [0, MST_SIZE.max - 1], default: 6 },
    { kind: 'int', key: 'threshold', label: 'Count values above', range: [1, 99], default: 40 },
  ],
};

/** Any pair the panel can produce, pinned inside the array and put back in order. */
export function clampRange(from: number, to: number, n: number): [number, number] {
  const pin = (x: number): number =>
    !Number.isFinite(x) ? 0 : Math.min(Math.max(Math.trunc(x), 0), Math.max(0, n - 1));
  const a = pin(from);
  const b = pin(to);
  return a <= b ? [a, b] : [b, a];
}

export function generateMergeSortTreeInput(seed: number, size = 8): MergeSortTreeInput {
  const rng = createRng(seed ^ 0x3f21);
  for (let attempt = 0; attempt < 60; attempt++) {
    const values = Array.from({ length: size }, () => rng.int(1, 99));
    const from = rng.int(0, size - 5);
    const to = rng.int(from + 3, size - 1);
    const span = values.slice(from, to + 1);
    /**
     * The threshold is one of the values inside the queried range, so "strictly greater" and
     * "greater or equal" give different answers. A threshold nothing equals lets a binary
     * search reach for either bound and still look right.
     */
    const threshold = span[rng.int(0, span.length - 1)] ?? 40;
    const above = span.filter((v) => v > threshold).length;
    // Neither everything nor nothing: an answer at either extreme hides where it came from.
    if (above > 0 && above < span.length - 1 && to - from + 1 < size) {
      return { values, from, to, threshold };
    }
  }
  const values = Array.from({ length: size }, (_, i) => ((i * 37) % 90) + 5);
  return { values, from: 1, to: size - 2, threshold: values[2] ?? 40 };
}

// ---- Threaded binary tree ---------------------------------------------------------------

export interface ThreadedTreeInput {
  values: number[];
}

export const threadedTreeSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Keys (insertion order)',
      size: { min: 3, max: 11, default: 7 },
      range: [1, 99],
      distinct: true,
    },
  ],
};

/**
 * Deepest the textbook stack walk gets on the BST these keys build. Tree height is the wrong
 * measure: a tree three levels deep whose depth is all to the right never puts more than one
 * node on the stack, and the page's whole point is the contrast with that peak.
 */
function stackPeak(values: readonly number[]): number {
  const nodes = values.map((value) => ({ value, left: -1, right: -1 }));
  nodes.forEach((node, i) => {
    if (i === 0) return;
    let at = 0;
    for (;;) {
      const cur = nodes[at];
      if (!cur) break;
      const side = node.value < cur.value ? 'left' : 'right';
      if (cur[side] === -1) {
        cur[side] = i;
        break;
      }
      at = cur[side];
    }
  });
  const stack: number[] = [];
  let peak = 0;
  let cursor = nodes.length > 0 ? 0 : -1;
  while (cursor !== -1 || stack.length > 0) {
    while (cursor !== -1) {
      stack.push(cursor);
      peak = Math.max(peak, stack.length);
      cursor = nodes[cursor]?.left ?? -1;
    }
    const top = stack.pop();
    if (top === undefined) break;
    cursor = nodes[top]?.right ?? -1;
  }
  return peak;
}

export function generateThreadedTreeInput(seed: number, size = 7): ThreadedTreeInput {
  const rng = createRng(seed ^ 0x7d3a);
  const pool = Array.from({ length: 99 }, (_, i) => i + 1);
  let first: number[] = rng.shuffle(pool).slice(0, size);
  for (let attempt = 0; attempt < 60; attempt++) {
    const values = attempt === 0 ? first : rng.shuffle(pool).slice(0, size);
    if (attempt === 0) first = values;
    // Zero against a peak of two is not a contrast worth drawing.
    if (stackPeak(values) >= 3) return { values };
  }
  return { values: first };
}

// ---- Game tree --------------------------------------------------------------------------

export interface GameTreeInput {
  leaves: number[];
}

export const gameTreeSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'leaves',
      label: 'Leaf scores (left to right)',
      size: { min: 4, max: 16, default: 16 },
      range: [-9, 9],
    },
  ],
};

/**
 * Leaves alpha-beta reaches on this tree, counted by a plain recursive search that exists only
 * to judge a candidate input. The page measures its own count; nothing here is ever compared
 * against it.
 */
function prunedLeafCount(leaves: readonly number[]): number {
  let seen = 0;
  const walk = (
    lo: number,
    hi: number,
    maximising: boolean,
    alpha: number,
    beta: number,
  ): number => {
    if (lo === hi) {
      seen += 1;
      return leaves[lo] ?? 0;
    }
    const mid = (lo + hi) >> 1;
    let a = alpha;
    let b = beta;
    let value = maximising ? -Infinity : Infinity;
    for (const [from, until] of [
      [lo, mid],
      [mid + 1, hi],
    ] as [number, number][]) {
      const child = walk(from, until, !maximising, a, b);
      if (maximising) {
        value = Math.max(value, child);
        a = Math.max(a, value);
      } else {
        value = Math.min(value, child);
        b = Math.min(b, value);
      }
      if (a >= b) break;
    }
    return value;
  };
  walk(0, leaves.length - 1, true, -Infinity, Infinity);
  return seen;
}

export function generateGameTreeInput(seed: number, size = 16): GameTreeInput {
  const rng = createRng(seed ^ 0x91ab);
  let first: number[] = Array.from({ length: size }, () => rng.int(-9, 9));
  for (let attempt = 0; attempt < 80; attempt++) {
    const leaves = attempt === 0 ? first : Array.from({ length: size }, () => rng.int(-9, 9));
    if (attempt === 0) first = leaves;
    // A quarter of the leaves cut away is enough for the two counts to be obviously different.
    if (prunedLeafCount(leaves) <= size - Math.max(2, Math.floor(size / 4))) return { leaves };
  }
  return { leaves: first };
}
