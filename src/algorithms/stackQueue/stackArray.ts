import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { capacitySchema, parseCapacityOps, type CapacityOpsInput } from './arrayOps';
import { formatOps, generateOps } from './ops';

const source = `class ArrayStack {
  data = new Array(capacity);
  top = 0;                                    // the next free slot, not the last used one
  push(v: number): void {
    if (this.top === this.data.length) throw new Error('full');
    this.data[this.top++] = v;                // one write, no allocation
  }
  pop(): number {
    if (this.top === 0) throw new Error('empty');
    return this.data[--this.top];             // the value stays in the slot
  }
  peek(): number { return this.data[this.top - 1]; }
}
`;

const ALLOWED = ['push', 'pop', 'peek'] as const;

export const stackArray = defineAlgorithm({
  id: 'stack-array',
  name: 'Stack on an array',
  category: 'stack-queue',
  structure: 'array',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(n)' },
  tags: ['stack', 'LIFO', 'contiguous'],
  source: { ts: source },
  inputSchema: capacitySchema('push 3, push 7, peek, pop, push 9, push 4, pop, pop'),
  generateInput: (seed) => ({
    ops: formatOps(generateOps(seed, ['push'], ['pop', 'peek'])),
    capacity: 6,
  }),
  run(input: CapacityOpsInput) {
    const { ops, capacity } = parseCapacityOps(input, ALLOWED, ['push']);
    /** Every slot exists from the start; only `top` says how much of it counts. */
    const t = ArrayTracer.fromValues(Array.from({ length: capacity }, () => 0));
    let top = 0;
    const output: (number | 'empty' | 'full')[] = [];

    const used = (): number[] => Array.from({ length: top }, (_, i) => i);
    const report = (): void => {
      t.highlight(used(), 'sorted');
      t.auxiliary('log', 'array', output.slice());
    };

    t.line(3).say(
      'The same stack, on an array instead of nodes. There is one block of memory and a count ' +
        'saying how much of it is in use; the marker sits on the value at the top. Nothing is allocated per push, and the values sit next ' +
        'to each other rather than wherever the allocator put them.',
    );
    const markTop = (): void => {
      t.pointer('top', top === 0 ? null : top - 1);
    };
    markTop();
    report();

    for (const op of ops) {
      if (op.name === 'push' && op.value !== undefined) {
        if (top === capacity) {
          output.push('full');
          t.line(5)
            .say(
              `push(${String(op.value)}) has nowhere to go: all ${plural(capacity, 'slot')} are ` +
                'in use. This is the cost of a fixed block — a linked stack would simply have ' +
                'allocated another node. The usual fix is to grow into a larger array.',
            )
            .highlight(used(), 'error');
          report();
          continue;
        }
        t.line(6)
          .say(`push(${String(op.value)}): write it into slot ${String(top)} and move top past it.`)
          .set(top, op.value);
        top++;
        markTop();
        report();
        continue;
      }

      if (op.name === 'peek') {
        if (top === 0) {
          output.push('empty');
          t.line(12).say('peek() on an empty stack: top is 0, so there is nothing below it.');
          report();
          continue;
        }
        const value = t.get(top - 1);
        output.push(value);
        t.line(12)
          .say(
            `peek() reads slot ${String(top - 1)}, just below top: ${String(value)}. Nothing moves.`,
          )
          .highlight([top - 1], 'compare');
        t.auxiliary('log', 'array', output.slice());
        continue;
      }

      if (top === 0) {
        output.push('empty');
        t.line(9).say('pop() on an empty stack: top is already 0.');
        report();
        continue;
      }
      const value = t.get(top - 1);
      output.push(value);
      top--;
      /**
       * Deliberately no write here. Popping only moves the index; the value is still sitting in
       * the slot, and the page says so, because "it looks like it is still there" is exactly the
       * confusion that leads to reading past top.
       */
      t.line(10)
        .say(
          `pop() returns ${String(value)} from slot ${String(top)} and steps top back. Notice the ` +
            'value is still in the slot: nothing was erased. It is out of the stack because top ' +
            'says so, and reading past top is how that goes wrong.',
        )
        .highlight([top], 'swap');
      markTop();
      report();
    }

    // Only one style should describe the live slots on the closing frame.
    t.highlight([], 'compare');
    t.highlight([], 'swap');
    t.highlight([], 'error');
    t.highlight([], 'sorted');
    t.line(3)
      .say(
        `Finished with ${plural(top, 'value')} on the stack, in the first ${String(top)} ` +
          `${top === 1 ? 'slot' : 'slots'} of ${plural(capacity, 'slot')}. No operation cost more ` +
          'than one index move and one write: a push that fits does both, a pop with something ' +
          'to return moves the index only, and peek — like anything refused — moves nothing at all.',
      )
      .highlight(used(), 'found');
    t.auxiliary('log', 'array', output.slice());
    t.auxiliary('state', 'map', { top, capacity, spare: capacity - top });
    return t.finish();
  },
});
