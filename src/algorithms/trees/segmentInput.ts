import { createRng, type Rng } from '@/engine/random';
import type { InputField, InputSchema } from '@/engine/registry';

/**
 * Shared input shapes for the three range-query pages. Small values keep the sums on the
 * nodes readable, and eight leaves is the largest tree that still fits on screen with a
 * range label under every node.
 */
const VALUE_RANGE: [number, number] = [1, 20];
const SIZE = { min: 4, max: 12, default: 8 };
const LAST = SIZE.max - 1;

const valuesField: InputField = {
  kind: 'intArray',
  key: 'values',
  label: 'Values',
  size: SIZE,
  range: VALUE_RANGE,
};

const intField = (
  key: string,
  label: string,
  range: [number, number],
  value: number,
): InputField => ({ kind: 'int', key, label, range, default: value });

export interface SegmentInput {
  values: number[];
  updateIndex: number;
  updateValue: number;
  queryFrom: number;
  queryTo: number;
}

export interface SegmentLazyInput {
  values: number[];
  updateFrom: number;
  updateTo: number;
  addend: number;
  queryFrom: number;
  queryTo: number;
}

/** Fenwick indices are 1-based, because the index arithmetic only works that way. */
export interface FenwickInput {
  values: number[];
  updateIndex: number;
  delta: number;
  prefixTo: number;
}

export const segmentSchema: InputSchema = {
  fields: [
    valuesField,
    intField('updateIndex', 'Point update at index', [0, LAST], 2),
    intField('updateValue', 'Point update to value', VALUE_RANGE, 15),
    intField('queryFrom', 'Query from', [0, LAST], 1),
    intField('queryTo', 'Query to', [0, LAST], 6),
  ],
};

export const segmentLazySchema: InputSchema = {
  fields: [
    valuesField,
    intField('updateFrom', 'Range update from', [0, LAST], 2),
    intField('updateTo', 'Range update to', [0, LAST], 5),
    intField('addend', 'Add to each', [1, 9], 4),
    intField('queryFrom', 'Query from', [0, LAST], 3),
    intField('queryTo', 'Query to', [0, LAST], 6),
  ],
};

export const fenwickSchema: InputSchema = {
  fields: [
    valuesField,
    intField('updateIndex', 'Add at index (1-based)', [1, SIZE.max], 5),
    intField('delta', 'Amount to add', [1, 9], 6),
    intField('prefixTo', 'Prefix sum up to (1-based)', [1, SIZE.max], 7),
  ],
};

/** Any number the panel can produce, pinned into `0 .. n - 1`. */
export function clampIndex(index: number, n: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.min(Math.max(Math.trunc(index), 0), Math.max(0, n - 1));
}

/** An inclusive span inside the array, with the ends put back in order if they arrive swapped. */
export function clampSpan(from: number, to: number, n: number): [number, number] {
  const a = clampIndex(from, n);
  const b = clampIndex(to, n);
  return a <= b ? [a, b] : [b, a];
}

/** A 1-based Fenwick index pinned into `1 .. n`. */
export function clampOneBased(index: number, n: number): number {
  if (!Number.isFinite(index)) return 1;
  return Math.min(Math.max(Math.trunc(index), 1), Math.max(1, n));
}

/** Plain loop over an inclusive span. Shares nothing with the traced pages. */
export function referenceRangeSum(values: readonly number[], from: number, to: number): number {
  let total = 0;
  for (let i = from; i <= to; i++) total += values[i] ?? 0;
  return total;
}

/** A fresh array with `addend` added across an inclusive span. */
export function referenceRangeAdd(
  values: readonly number[],
  from: number,
  to: number,
  addend: number,
): number[] {
  return values.map((v, i) => (i >= from && i <= to ? v + addend : v));
}

/** Sum of the first `to` values, counting from one, which is what a Fenwick tree answers. */
export function referencePrefixSum(values: readonly number[], to: number): number {
  let total = 0;
  for (let i = 0; i < to; i++) total += values[i] ?? 0;
  return total;
}

/**
 * Which nodes a range update tags, and how many of those tags a later range query has to
 * push down, over the ranges alone. The generator uses it to refuse a query that happens to
 * line up with the tagged nodes: such a query answers correctly without ever pushing, and a
 * lazy page that never pushes shows nothing.
 */
export function lazyShape(
  n: number,
  updateFrom: number,
  updateTo: number,
  queryFrom: number,
  queryTo: number,
): { tagged: number; pushes: number } {
  const tagged = new Set<number>();
  const mark = (node: number, lo: number, hi: number): void => {
    if (updateTo < lo || hi < updateFrom) return;
    if (updateFrom <= lo && hi <= updateTo) {
      // A leaf has no children, so it never carries a tag and never pushes one down.
      if (lo < hi) tagged.add(node);
      return;
    }
    const mid = (lo + hi) >> 1;
    mark(2 * node, lo, mid);
    mark(2 * node + 1, mid + 1, hi);
  };
  mark(1, 0, n - 1);
  const total = tagged.size;

  let pushes = 0;
  const ask = (node: number, lo: number, hi: number): void => {
    if (queryTo < lo || hi < queryFrom) return;
    if (queryFrom <= lo && hi <= queryTo) return;
    const mid = (lo + hi) >> 1;
    if (tagged.has(node)) {
      pushes++;
      tagged.delete(node);
      if (lo < mid) tagged.add(2 * node);
      if (mid + 1 < hi) tagged.add(2 * node + 1);
    }
    ask(2 * node, lo, mid);
    ask(2 * node + 1, mid + 1, hi);
  };
  ask(1, 0, n - 1);
  return { tagged: total, pushes };
}

function randomValues(rng: Rng, size = SIZE.default): number[] {
  return Array.from({ length: size }, () => rng.int(VALUE_RANGE[0], VALUE_RANGE[1]));
}

/** A span of at least two indices that is never the whole array: partial overlap is the lesson. */
function spanInside(rng: Rng, n: number): [number, number] {
  const from = rng.int(0, Math.max(0, n - 2));
  const to = rng.int(Math.min(from + 1, n - 1), n - 1);
  return from === 0 && to === n - 1 ? [1, n - 1] : [from, to];
}

/** A different value from the one already there, so the point update is visible. */
function shiftedValue(rng: Rng, current: number): number {
  const span = VALUE_RANGE[1] - VALUE_RANGE[0] + 1;
  const shift = rng.int(1, span - 1);
  return ((current - VALUE_RANGE[0] + shift) % span) + VALUE_RANGE[0];
}

export function generateSegmentInput(seed: number): SegmentInput {
  const rng = createRng(seed);
  const values = randomValues(rng);
  const n = values.length;
  const updateIndex = rng.int(0, n - 1);
  const updateValue = shiftedValue(rng, values[updateIndex] ?? VALUE_RANGE[0]);
  const [queryFrom, queryTo] = spanInside(rng, n);
  return { values, updateIndex, updateValue, queryFrom, queryTo };
}

export function generateSegmentLazyInput(seed: number): SegmentLazyInput {
  const rng = createRng(seed);
  const values = randomValues(rng);
  const n = values.length;
  const addend = rng.int(2, 9);

  // Only an update that parks a tag on a node above the leaves has anything to push down later.
  const updates: [number, number][] = [];
  for (let from = 0; from < n; from++) {
    for (let to = from + 1; to < n; to++) {
      if (from === 0 && to === n - 1) continue;
      if (lazyShape(n, from, to, 0, 0).tagged > 0) updates.push([from, to]);
    }
  }
  const chosen = updates.length > 0 ? updates[rng.int(0, updates.length - 1)] : undefined;
  const [updateFrom, updateTo] = chosen ?? spanInside(rng, n);

  // And only a query that opens one of those nodes actually shows the tag being paid.
  const spans: [number, number][] = [];
  for (let from = 0; from < n; from++) {
    for (let to = from; to < n; to++) {
      if (lazyShape(n, updateFrom, updateTo, from, to).pushes > 0) spans.push([from, to]);
    }
  }
  const pick = spans.length > 0 ? spans[rng.int(0, spans.length - 1)] : undefined;
  const [queryFrom, queryTo] = pick ?? [0, n - 1];
  return { values, updateFrom, updateTo, addend, queryFrom, queryTo };
}

/** Bits set in `i`: the number of blocks a prefix query up to `i` adds together. */
function blockCount(i: number): number {
  let bits = 0;
  for (let k = i; k > 0; k -= k & -k) bits++;
  return bits;
}

export function generateFenwickInput(seed: number): FenwickInput {
  const rng = createRng(seed);
  const values = randomValues(rng);
  const n = values.length;
  const updateIndex = rng.int(1, n);
  const delta = rng.int(2, 9);
  // A prefix made of one block walks down once and shows nothing about the decomposition.
  const spread: number[] = [];
  for (let i = 1; i <= n; i++) if (blockCount(i) >= 2) spread.push(i);
  const prefixTo = spread.length > 0 ? (spread[rng.int(0, spread.length - 1)] ?? n) : n;
  return { values, updateIndex, delta, prefixTo };
}
