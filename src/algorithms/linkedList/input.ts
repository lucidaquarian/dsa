import { createRng } from '@/engine/random';
import type { InputField, InputSchema } from '@/engine/registry';
import type { ListInsertInput, ListInput, ListValueInput } from './types';

const RANGE: [number, number] = [1, 99];
const SIZE = { min: 0, max: 12, default: 6 };

const valuesField: InputField = {
  kind: 'intArray',
  key: 'values',
  label: 'Values',
  size: SIZE,
  range: RANGE,
};
const valueField: InputField = {
  kind: 'int',
  key: 'value',
  label: 'Value',
  range: RANGE,
  default: 42,
};

export const listSchema: InputSchema = { fields: [valuesField] };
export const listValueSchema: InputSchema = { fields: [valuesField, valueField] };
export const listInsertSchema: InputSchema = {
  fields: [
    valuesField,
    valueField,
    {
      kind: 'select',
      key: 'position',
      label: 'Position',
      options: ['head', 'tail', 'index'],
      default: 'index',
    },
    { kind: 'int', key: 'index', label: 'Index', range: [0, SIZE.max], default: 2 },
  ],
};

export function generateListInput(seed: number, size = SIZE.default): ListInput {
  const rng = createRng(seed);
  return { values: Array.from({ length: size }, () => rng.int(RANGE[0], RANGE[1])) };
}

/** Value present in the list about two thirds of the time. */
export function generateListValueInput(seed: number): ListValueInput {
  const rng = createRng(seed);
  const { values } = generateListInput(seed);
  const present = rng.next() < 0.67 && values.length > 0;
  const value = present
    ? (values[rng.int(0, values.length - 1)] ?? RANGE[0])
    : rng.int(RANGE[0], RANGE[1]);
  return { values, value };
}

export function generateListInsertInput(seed: number): ListInsertInput {
  const rng = createRng(seed);
  const { values } = generateListInput(seed);
  const positions = ['head', 'tail', 'index'] as const;
  const position = positions[rng.int(0, 2)] ?? 'index';
  return { values, value: rng.int(RANGE[0], RANGE[1]), position, index: rng.int(0, values.length) };
}

export interface CycleInput {
  values: number[];
  entersAt: number;
}

/** Values plus where the tail links back to, or −1 for a list that simply ends. */
export const cycleSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 2, max: 12, default: 8 },
      range: RANGE,
    },
    {
      kind: 'int',
      key: 'entersAt',
      label: 'Tail links back to index (−1 for none)',
      range: [-1, 11],
      default: 3,
    },
  ],
};

/** A cycle about two thirds of the time, so runs that find none also turn up. */
export function generateCycleInput(seed: number, size = 8): CycleInput {
  const rng = createRng(seed);
  const values = Array.from({ length: size }, () => rng.int(RANGE[0], RANGE[1]));
  const looped = rng.next() < 0.67;
  return { values, entersAt: looped ? rng.int(0, size - 1) : -1 };
}

export interface NthInput {
  values: number[];
  n: number;
}

export const nthSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 1, max: 12, default: 7 },
      range: RANGE,
    },
    { kind: 'int', key: 'n', label: 'Nth from the end', range: [1, 12], default: 3 },
  ],
};

export function generateNthInput(seed: number, size = 7): NthInput {
  const rng = createRng(seed);
  const values = Array.from({ length: size }, () => rng.int(RANGE[0], RANGE[1]));
  // sometimes past the end, so the case that has to be rejected also appears
  return { values, n: rng.next() < 0.85 ? rng.int(1, size) : size + rng.int(1, 2) };
}

export interface TwoListInput {
  a: number[];
  b: number[];
}

export const twoListSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'a',
      label: 'First list (sorted)',
      size: { min: 0, max: 8, default: 4 },
      range: RANGE,
      sorted: true,
    },
    {
      kind: 'intArray',
      key: 'b',
      label: 'Second list (sorted)',
      size: { min: 0, max: 8, default: 4 },
      range: RANGE,
      sorted: true,
    },
  ],
};

export function generateTwoListInput(seed: number): TwoListInput {
  const rng = createRng(seed);
  const pick = (count: number): number[] =>
    Array.from({ length: count }, () => rng.int(RANGE[0], RANGE[1])).sort((x, y) => x - y);
  return { a: pick(rng.int(2, 5)), b: pick(rng.int(2, 5)) };
}
