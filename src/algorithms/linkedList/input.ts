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
