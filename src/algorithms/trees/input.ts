import { createRng } from '@/engine/random';
import type { InputField, InputSchema } from '@/engine/registry';

const RANGE: [number, number] = [1, 99];
const SIZE = { min: 1, max: 12, default: 7 };

const valuesField: InputField = {
  kind: 'intArray',
  key: 'values',
  label: 'Values (insertion order)',
  size: SIZE,
  range: RANGE,
  distinct: true,
};
const valueField: InputField = {
  kind: 'int',
  key: 'value',
  label: 'Value',
  range: RANGE,
  default: 42,
};

export interface TreeInput {
  values: number[];
}
export interface TreeValueInput extends TreeInput {
  value: number;
}
export type TraversalOrder = 'inorder' | 'preorder' | 'postorder' | 'levelorder';
export interface TraversalInput extends TreeInput {
  order: TraversalOrder;
}

export const treeSchema: InputSchema = { fields: [valuesField] };
export const treeValueSchema: InputSchema = { fields: [valuesField, valueField] };
export const traversalSchema: InputSchema = {
  fields: [
    valuesField,
    {
      kind: 'select',
      key: 'order',
      label: 'Order',
      options: ['inorder', 'preorder', 'postorder', 'levelorder'],
      default: 'inorder',
    },
  ],
};

export function generateTreeInput(seed: number, size = SIZE.default): TreeInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i);
  return { values: rng.shuffle(pool).slice(0, size) };
}

/** Value present about two thirds of the time. */
export function generateTreeValueInput(seed: number): TreeValueInput {
  const rng = createRng(seed);
  const { values } = generateTreeInput(seed);
  const present = rng.next() < 0.67;
  let value = present
    ? (values[rng.int(0, values.length - 1)] ?? RANGE[0])
    : rng.int(RANGE[0], RANGE[1]);
  while (!present && values.includes(value)) value = rng.int(RANGE[0], RANGE[1]);
  return { values, value };
}

export function generateTraversalInput(seed: number): TraversalInput {
  const rng = createRng(seed);
  const orders: TraversalOrder[] = ['inorder', 'preorder', 'postorder', 'levelorder'];
  return { ...generateTreeInput(seed), order: orders[rng.int(0, 3)] ?? 'inorder' };
}
