import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

/** Eight columns: wide enough for the patterns to differ, narrow enough to label every bit. */
export const WIDTH = 8;

export const bitsOf = (n: number): number[] =>
  Array.from({ length: WIDTH }, (_, i) => (n >> (WIDTH - 1 - i)) & 1);

export const labels = (): string[] =>
  Array.from({ length: WIDTH }, (_, i) => String(2 ** (WIDTH - 1 - i)));

export interface PairInput {
  a: number;
  b: number;
  op: string;
}

export const OPS = ['AND', 'OR', 'XOR', 'NOT a', 'a << 1', 'a >> 1'] as const;
export type Op = (typeof OPS)[number];

export const pairSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'a', label: 'a', range: [0, 255], default: 180 },
    { kind: 'int', key: 'b', label: 'b', range: [0, 255], default: 92 },
    { kind: 'select', key: 'op', label: 'Operation', options: [...OPS], default: 'AND' },
  ],
};

export function applyOp(op: string, a: number, b: number): number {
  switch (op) {
    case 'OR':
      return (a | b) & 0xff;
    case 'XOR':
      return (a ^ b) & 0xff;
    case 'NOT a':
      return ~a & 0xff;
    case 'a << 1':
      return (a << 1) & 0xff;
    case 'a >> 1':
      return a >> 1;
    default:
      return a & b & 0xff;
  }
}

/**
 * Operands that differ in most positions, so every operator has something to show: two numbers
 * agreeing everywhere make AND, OR and XOR look almost alike.
 */
export function generatePair(seed: number): PairInput {
  const rng = createRng(seed);
  const op = OPS[rng.int(0, OPS.length - 1)] ?? 'AND';
  for (let attempt = 0; attempt < 200; attempt++) {
    const a = rng.int(1, 255);
    const b = rng.int(1, 255);
    const differing = bitsOf(a).filter((bit, i) => bit !== bitsOf(b)[i]).length;
    const setA = bitsOf(a).filter((bit) => bit === 1).length;
    if (differing >= 3 && differing <= 6 && setA >= 3 && setA <= 6) return { a, b, op };
  }
  return { a: 180, b: 92, op };
}

export interface MaskInput {
  n: number;
  position: number;
  action: string;
}

export const ACTIONS = ['set', 'clear', 'toggle', 'check'] as const;

export const maskSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'n', label: 'Number', range: [0, 255], default: 180 },
    {
      kind: 'int',
      key: 'position',
      label: 'Bit position (0 is the rightmost)',
      range: [0, 7],
      default: 3,
    },
    { kind: 'select', key: 'action', label: 'Action', options: [...ACTIONS], default: 'set' },
  ],
};

/**
 * A position whose bit is the opposite of what the action wants, so the number visibly changes:
 * setting a bit already set, or clearing one already clear, does nothing at all.
 */
export function generateMask(seed: number): MaskInput {
  const rng = createRng(seed);
  const action = ACTIONS[rng.int(0, ACTIONS.length - 1)] ?? 'set';
  for (let attempt = 0; attempt < 200; attempt++) {
    const n = rng.int(1, 255);
    const position = rng.int(0, WIDTH - 1);
    const bit = (n >> position) & 1;
    if (action === 'set' && bit === 1) continue;
    if (action === 'clear' && bit === 0) continue;
    return { n, position, action };
  }
  return { n: 180, position: 3, action };
}

export interface NumberInput {
  n: number;
}

export const countSchema: InputSchema = {
  fields: [{ kind: 'int', key: 'n', label: 'Number', range: [0, 255], default: 156 }],
};

export const popCount = (n: number): number => bitsOf(n).filter((bit) => bit === 1).length;

/** Four or five bits set: enough rounds of Kernighan's loop to see the pattern. */
export function generateCount(seed: number): NumberInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 200; attempt++) {
    const n = rng.int(1, 255);
    const set = popCount(n);
    if (set >= 4 && set <= 5) return { n };
  }
  return { n: 156 };
}

export interface TrickInput {
  trick: string;
  values: number[];
}

export const TRICKS = ['power of two', 'single number', 'swap'] as const;

export const trickSchema: InputSchema = {
  fields: [
    {
      kind: 'select',
      key: 'trick',
      label: 'Trick',
      options: [...TRICKS],
      default: 'single number',
    },
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 1, max: 9, default: 7 },
      range: [1, 60],
    },
  ],
};

/**
 * Every value paired except one, in a shuffled order — the point of the XOR trick is that the
 * pairs cancel wherever they sit, so an input with the pairs adjacent would prove nothing.
 */
export function generateTrick(seed: number): TrickInput {
  const rng = createRng(seed);
  const trick = TRICKS[rng.int(0, TRICKS.length - 1)] ?? 'single number';
  if (trick === 'single number') {
    const pairs = rng.int(2, 3);
    const pool: number[] = [];
    while (pool.length < pairs) {
      const value = rng.int(1, 60);
      if (!pool.includes(value)) pool.push(value);
    }
    let lone = rng.int(1, 60);
    while (pool.includes(lone)) lone = rng.int(1, 60);
    return { trick, values: rng.shuffle([...pool, ...pool, lone]) };
  }
  if (trick === 'swap') return { trick, values: [rng.int(5, 60), rng.int(5, 60)] };
  // Half the seeds are a power of two, so both answers turn up. Kept inside the editor's
  // range so a generated input is one the input editor could also have produced by hand.
  const power = 2 ** rng.int(1, 5);
  let other = rng.int(3, 60);
  while ((other & (other - 1)) === 0) other = rng.int(3, 60);
  return { trick, values: [rng.next() < 0.5 ? power : other] };
}
