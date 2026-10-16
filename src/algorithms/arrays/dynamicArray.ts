import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generatePushInput, pushSchema, type PushInput } from './input';

const source = `push(v) {
  if (length === capacity) {
    capacity = capacity * 2;                // double, never add a constant
    const bigger = new Array(capacity);
    for (let i = 0; i < length; i++)        // the expensive part, and it is rare
      bigger[i] = store[i];
    store = bigger;
  }
  store[length] = v;
  length = length + 1;
}
`;

export const dynamicArray = defineAlgorithm({
  id: 'dynamic-array',
  name: 'Dynamic array: growth by doubling',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['amortised', 'resizing', 'doubling', 'contiguous'],
  source: { ts: source },
  inputSchema: pushSchema(),
  generateInput: (seed) => generatePushInput(seed),
  run(input: PushInput) {
    const t = ArrayTracer.fromValues([]);
    let capacity = Math.max(1, Math.min(8, input.capacity));
    let copies = 0;
    let resizes = 0;

    t.line(1)
      .say(
        `An array in memory has a fixed size, so a growable one keeps a store with room to ` +
          `spare. This one starts with room for ${String(capacity)}. When it fills, the store ` +
          'is replaced by a bigger one and everything is copied across.',
      )
      // Each capacity the store reaches is a phase of the run, which is what the scrubber
      // labels: the pushes between two resizes are the cheap ones the doubling pays for.
      //
      // This opening one is at step 1, so the axis drops it and the ticks are the doublings.
      // That means the axis is plain whenever fewer than two doublings happen, which legal
      // input reaches easily — `capacity` is editable over [1, 8] and `values` holds 3 to 20,
      // so capacity 8 with 3 values never doubles at all and capacity 8 with 16 values doubles
      // once. Defensible, since a run with no doubling has no doubling to name, but the seed
      // sweep is no evidence of it either way: `generatePushInput` pins capacity to 1 and the
      // value count to 11 on every seed, so every seed shows four ticks.
      .phase(`capacity ${String(capacity)}`);
    t.auxiliary('store', 'map', { length: 0, capacity, copies: 0, resizes: 0 });

    for (const value of input.values) {
      const length = t.size();
      if (length === capacity) {
        capacity *= 2;
        resizes++;
        t.line(3)
          .say(
            `The store is full at ${String(length)}. Doubling it to ${String(capacity)} — the ` +
              'size is doubled rather than nudged up, and that choice is what makes the average ' +
              'push cheap.',
          )
          .phase(`capacity ${String(capacity)}`);
        t.highlight(
          Array.from({ length }, (_, i) => i),
          'swap',
        );
        t.line(5).say(
          `Copying ${String(length)} ${length === 1 ? 'value' : 'values'} into the new store. ` +
            'This is the O(n) step, and it happens rarely enough to be worth it.',
        );
        copies += length;
        t.auxiliary('store', 'map', { length, capacity, copies, resizes });
      }

      t.line(9)
        .say(
          `Push ${String(value)} into slot ${String(t.size())}. There is room, so this is one ` +
            'write and nothing else.',
        )
        .highlight([], 'swap');
      t.append(value);
      t.highlight([t.size() - 1], 'found');
      t.auxiliary('store', 'map', { length: t.size(), capacity, copies, resizes });
    }

    const n = t.size();
    t.line(10)
      .say(
        `${String(n)} pushes cost ${String(n)} writes plus ${String(copies)} copies across ` +
          `${String(resizes)} ${resizes === 1 ? 'resize' : 'resizes'}. Each doubling copies ` +
          'what every doubling before it copied, plus one more, so the copies always total ' +
          `under twice the pushes — ${String(Math.round((copies / Math.max(1, n)) * 100) / 100)} ` +
          'per push here. That is what keeps the average push constant even though the worst ' +
          'one is not.',
      )
      .highlight([], 'found');
    t.markSorted(Array.from({ length: n }, (_, i) => i));
    t.line(10).auxiliary('store', 'map', {
      length: n,
      capacity,
      copies,
      resizes,
      'copies per push': n === 0 ? 0 : Math.round((copies / n) * 100) / 100,
    });
    return t.finish();
  },
});
