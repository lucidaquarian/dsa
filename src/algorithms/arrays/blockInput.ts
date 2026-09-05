import { createRng, type Rng } from '@/engine/random';
import type { InputField, InputSchema } from '@/engine/registry';

/**
 * Shared input shapes for the three pages that answer range questions out of a precomputed
 * summary: the sparse table, sqrt decomposition, and Mo's algorithm. Sizes are picked so the
 * summary is legible — twelve columns is the widest sparse table that keeps four characters in
 * a cell, and sixteen values split into four blocks of four, which is the smallest array where
 * "two partial blocks and some whole ones" is a real sentence rather than a special case.
 */
const SPARSE_SIZE = { min: 4, max: 16, default: 12 };
const SPARSE_RANGE: [number, number] = [1, 60];
const BLOCK_SIZE = { min: 8, max: 20, default: 16 };
const BLOCK_RANGE: [number, number] = [1, 40];
/** Mo's counts distinct values, so the pool has to be small enough for repeats to be common. */
const MO_SIZE = { min: 8, max: 20, default: 16 };
const MO_RANGE: [number, number] = [1, 8];

export interface SparseInput {
  values: number[];
  queryFrom: number;
  queryTo: number;
}

export interface SqrtInput {
  values: number[];
  queryFrom: number;
  queryTo: number;
}

export interface MoInput {
  values: number[];
  /** `from-to` pairs, comma separated, in the order they were asked. */
  queries: string;
}

export interface Query {
  from: number;
  to: number;
}

const valuesField = (
  label: string,
  size: { min: number; max: number; default: number },
  range: [number, number],
): InputField => ({ kind: 'intArray', key: 'values', label, size, range });

const intField = (
  key: string,
  label: string,
  range: [number, number],
  value: number,
): InputField => ({ kind: 'int', key, label, range, default: value });

export const sparseSchema: InputSchema = {
  fields: [
    valuesField('Values', SPARSE_SIZE, SPARSE_RANGE),
    intField('queryFrom', 'Query from', [0, SPARSE_SIZE.max - 1], 2),
    intField('queryTo', 'Query to', [0, SPARSE_SIZE.max - 1], 8),
  ],
};

export const sqrtSchema: InputSchema = {
  fields: [
    valuesField('Values', BLOCK_SIZE, BLOCK_RANGE),
    intField('queryFrom', 'Query from', [0, BLOCK_SIZE.max - 1], 2),
    intField('queryTo', 'Query to', [0, BLOCK_SIZE.max - 1], 13),
  ],
};

export const mosSchema: InputSchema = {
  fields: [
    valuesField('Values', MO_SIZE, MO_RANGE),
    {
      kind: 'string',
      key: 'queries',
      label: 'Queries (from-to), in the order asked',
      maxLength: 64,
      default: '3-14, 0-12, 6-15, 1-11, 5-13, 2-15',
    },
  ],
};

/** The block width every page here uses: ⌈√n⌉, which balances the two halves of the cost. */
export function blockSize(n: number): number {
  return Math.max(1, Math.ceil(Math.sqrt(Math.max(1, n))));
}

/** Plain scan of an inclusive span. Shares nothing with the traced pages. */
export function referenceRangeMin(values: readonly number[], from: number, to: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = from; i <= to; i++) best = Math.min(best, values[i] ?? Number.POSITIVE_INFINITY);
  return best;
}

/** Plain scan again, this time counting how many different values the span holds. */
export function referenceDistinct(values: readonly number[], from: number, to: number): number {
  const seen = new Set<number>();
  for (let i = from; i <= to; i++) seen.add(values[i] ?? 0);
  return seen.size;
}

/**
 * Tolerant on purpose, like the range-update field on the difference-array page: anything that
 * does not parse, or falls outside the array, is dropped rather than throwing.
 */
export function parseQueries(text: string, n: number): Query[] {
  const out: Query[] = [];
  for (const part of text.split(',')) {
    const m = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(part);
    if (!m) continue;
    const from = Number(m[1]);
    const to = Number(m[2]);
    if (from > to || to >= n) continue;
    out.push({ from, to });
  }
  return out;
}

function randomValues(rng: Rng, size: number, range: [number, number]): number[] {
  return Array.from({ length: size }, () => rng.int(range[0], range[1]));
}

export function generateSparseInput(seed: number): SparseInput {
  const rng = createRng(seed);
  const values = randomValues(rng, SPARSE_SIZE.default, SPARSE_RANGE);
  const n = values.length;
  // A span whose length is a power of two is answered by two blocks that happen to sit side by
  // side, and the overlap — the only interesting thing on the page — never appears.
  const spans: [number, number][] = [];
  for (let from = 0; from < n; from++) {
    for (let to = from + 2; to < n; to++) {
      const len = to - from + 1;
      if ((len & (len - 1)) !== 0) spans.push([from, to]);
    }
  }
  const pick = spans[rng.int(0, Math.max(0, spans.length - 1))] ?? [0, n - 1];
  return { values, queryFrom: pick[0], queryTo: pick[1] };
}

export function generateSqrtInput(seed: number): SqrtInput {
  const rng = createRng(seed);
  const values = randomValues(rng, BLOCK_SIZE.default, BLOCK_RANGE);
  const n = values.length;
  const b = blockSize(n);
  // Both ends partial and at least one whole block in between: the shape the page is about.
  const spans: [number, number][] = [];
  for (let from = 0; from < n; from++) {
    for (let to = from; to < n; to++) {
      if (from % b !== 0 && to % b !== b - 1 && to - from + 1 > 2 * b) spans.push([from, to]);
    }
  }
  const pick = spans[rng.int(0, Math.max(0, spans.length - 1))] ?? [0, n - 1];
  return { values, queryFrom: pick[0], queryTo: pick[1] };
}

/**
 * Six long queries in the order they were asked. Long, because Mo's only pays for itself when a
 * query costs more to answer than a pointer costs to move; asked out of order, because putting
 * them back in the asked order at the end is the part of the algorithm that goes wrong.
 */
export function generateMoInput(seed: number): MoInput {
  const rng = createRng(seed);
  const values = randomValues(rng, MO_SIZE.default, MO_RANGE);
  const n = values.length;
  const least = Math.max(2, Math.floor(n * 0.6));
  const queries: Query[] = [];
  while (queries.length < 6) {
    const from = rng.int(0, n - least);
    const to = rng.int(from + least - 1, n - 1);
    const clash = queries.some((q) => q.from === from && q.to === to);
    if (!clash) queries.push({ from, to });
  }
  return { values, queries: queries.map((q) => `${q.from}-${q.to}`).join(', ') };
}
