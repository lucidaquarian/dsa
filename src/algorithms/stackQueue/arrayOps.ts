import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';
import { formatOps, parseOps, type Op } from './ops';

export interface CapacityOpsInput {
  ops: string;
  capacity: number;
}

export const CAPACITY = { min: 3, max: 10, default: 6 };

export const capacitySchema = (fallback: string): InputSchema => ({
  fields: [
    { kind: 'string', key: 'ops', label: 'Operations', maxLength: 160, default: fallback },
    {
      kind: 'int',
      key: 'capacity',
      label: 'Capacity',
      range: [CAPACITY.min, CAPACITY.max],
      default: CAPACITY.default,
    },
  ],
});

export const parseCapacityOps = (
  input: CapacityOpsInput,
  allowed: readonly string[],
  withValue: readonly string[],
): { ops: Op[]; capacity: number } => ({
  ops: parseOps(input.ops, allowed, withValue),
  capacity: Math.min(Math.max(input.capacity, CAPACITY.min), CAPACITY.max),
});

/**
 * Replays a run of enqueues and dequeues to see where the rear index finishes. A queue that
 * never reaches the end of its array shows nothing that a plain array queue would not, so the
 * generator keeps trying until the indices actually wrap.
 */
function wraps(ops: readonly Op[], capacity: number): boolean {
  let front = 0;
  let size = 0;
  for (const op of ops) {
    if (op.name === 'enqueue') {
      if (size === capacity) continue;
      // Mirrors the page exactly: the slot written is (front + size) mod capacity, and the live
      // region is split precisely when that lands before the front.
      if ((front + size) % capacity < front) return true;
      size++;
    } else if (size > 0) {
      front = (front + 1) % capacity;
      size--;
    }
  }
  return false;
}

export function generateWrappingOps(seed: number, capacity: number, count = 12): string {
  const rng = createRng(seed);
  const attempt = (): Op[] => {
    const ops: Op[] = [];
    let size = 0;
    for (let i = 0; i < count; i++) {
      // Weighted towards enqueue while there is room, so the rear runs at the array's end.
      const add = size === 0 || (size < capacity && rng.next() < 0.65);
      if (add) {
        ops.push({ name: 'enqueue', value: rng.int(1, 99) });
        size++;
      } else {
        ops.push({ name: 'dequeue' });
        size--;
      }
    }
    return ops;
  };
  let ops = attempt();
  for (let tries = 0; tries < 24 && !wraps(ops, capacity); tries++) ops = attempt();
  if (!wraps(ops, capacity)) {
    // Fill it, empty most of it, then fill again: this always runs off the end.
    const forced: Op[] = [];
    for (let i = 0; i < capacity; i++) forced.push({ name: 'enqueue', value: rng.int(1, 99) });
    for (let i = 0; i < capacity - 1; i++) forced.push({ name: 'dequeue' });
    for (let i = 0; i < 3; i++) forced.push({ name: 'enqueue', value: rng.int(1, 99) });
    return formatOps(forced);
  }
  return formatOps(ops);
}
