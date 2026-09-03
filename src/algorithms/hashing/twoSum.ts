import { createRng } from '@/engine/random';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { HashTracer } from '@/engine/tracer';

const source = `function twoSum(nums: number[], target: number): [number, number] | null {
  const seen = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need)!, i];
    seen.set(nums[i], i);
  }
  return null;
}
`;

export interface TwoSumInput {
  values: number[];
  target: number;
}

const M = 7;

const schema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Numbers',
      size: { min: 2, max: 12, default: 8 },
      range: [1, 40],
    },
    { kind: 'int', key: 'target', label: 'Target', range: [2, 80], default: 30 },
  ],
};

export const twoSum = defineAlgorithm({
  id: 'two-sum',
  name: 'Two-sum with a hash map',
  category: 'hashing',
  structure: 'hash',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['hash-map', 'complement', 'one-pass', 'application'],
  source: { ts: source },
  inputSchema: schema,
  generateInput: (seed) => {
    const rng = createRng(seed);
    const n = rng.int(6, 10);
    const values = Array.from({ length: n }, () => rng.int(1, 40));
    const i = rng.int(0, n - 2);
    const j = rng.int(i + 1, n - 1);
    return { values, target: (values[i] ?? 0) + (values[j] ?? 0) };
  },
  run(input: TwoSumInput) {
    const nums = input.values;
    const target = input.target;
    const t = HashTracer.empty(M, 'chaining');
    const slotOf = (v: number) => ((v % M) + M) % M;
    t.line(2)
      .say(
        `seen maps each value to its index; here it is a ${M}-bucket chained table keyed by value mod ${M}.`,
      )
      .auxiliary('nums', 'array', nums);
    for (let i = 0; i < nums.length; i++) {
      const v = nums[i] ?? 0;
      const need = target - v;
      t.line(4)
        .say(`i = ${i}, nums[i] = ${v}: we need ${target} − ${v} = ${need}.`)
        .auxiliary('i', 'map', { i, value: v, need });
      const slot = slotOf(need);
      t.pointer('need', slot);
      const hit = t.bucket(slot).find((e) => e.key === String(need));
      if (hit) {
        t.line(5)
          .say(
            `${need} is in the map at index ${String(hit.value)}: answer [${String(hit.value)}, ${i}].`,
          )
          .highlightEntry([hit.key], 'found');
        t.highlightSlot([slot], 'found');
        t.pointer('need', null);
        t.auxiliary('result', 'map', { pair: [Number(hit.value), i], sum: target });
        return t.finish();
      }
      t.line(5)
        .say(
          `${need} is not in bucket ${slot} (${
            t.bucket(slot).length === 0
              ? 'empty'
              : t
                  .bucket(slot)
                  .map((e) => e.key)
                  .join(', ')
          }).`,
        )
        .highlightSlot([slot], 'compare');
      const mine = slotOf(v);
      const existing = t.find(String(v));
      t.pointer('need', null);
      if (existing) {
        t.line(6)
          .say(`Store ${v} → ${i}, replacing the earlier index.`)
          .setValue(existing.slot, String(v), i);
      } else {
        t.line(6).say(`Store ${v} → ${i} in bucket ${mine}.`).insert(mine, String(v), i);
      }
      t.highlightSlot([], 'compare');
    }
    t.line(8)
      .say(`No two numbers add up to ${target}.`)
      .auxiliary('result', 'map', { pair: null, sum: target });
    return t.finish();
  },
});
