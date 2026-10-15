import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import {
  capacitySchema,
  generateWrappingOps,
  parseCapacityOps,
  type CapacityOpsInput,
} from './arrayOps';

const source = `class CircularQueue {
  data = new Array(capacity);
  front = 0; size = 0;                        // rear is derived, not stored
  enqueue(v: number): void {
    if (this.size === this.data.length) throw new Error('full');
    this.data[(this.front + this.size) % this.data.length] = v;
    this.size++;                              // the modulo is the whole trick
  }
  dequeue(): number {
    if (this.size === 0) throw new Error('empty');
    const v = this.data[this.front];
    this.front = (this.front + 1) % this.data.length;
    this.size--;
    return v;
  }
}
`;

const ALLOWED = ['enqueue', 'dequeue'] as const;

export const queueCircular = defineAlgorithm({
  id: 'queue-circular',
  name: 'Circular queue on an array',
  category: 'stack-queue',
  structure: 'array',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(n)' },
  tags: ['queue', 'FIFO', 'wrap-around', 'contiguous'],
  source: { ts: source },
  inputSchema: capacitySchema(
    'enqueue 4, enqueue 8, enqueue 1, dequeue, dequeue, enqueue 6, enqueue 2, enqueue 9, enqueue 5',
  ),
  generateInput: (seed) => ({ ops: generateWrappingOps(seed, 6), capacity: 6 }),
  run(input: CapacityOpsInput) {
    const { ops, capacity } = parseCapacityOps(input, ALLOWED, ['enqueue']);
    const t = ArrayTracer.fromValues(Array.from({ length: capacity }, () => 0));
    let front = 0;
    let size = 0;
    let wrapped = false;
    const output: (number | 'empty' | 'full')[] = [];

    /** The live cells, which is the run from front that may pass the end and continue at 0. */
    const occupied = (): number[] => Array.from({ length: size }, (_, i) => (front + i) % capacity);

    const report = (): void => {
      t.highlight(occupied(), 'sorted');
      t.auxiliary('queue', 'map', {
        front,
        rear: size === 0 ? '—' : (front + size - 1) % capacity,
        size,
        wrapped: wrapped ? 'yes' : 'not yet',
      });
    };

    t.line(3).say(
      'A queue on a fixed array. Taking from the front would leave a hole at the start, and ' +
        'shuffling everything down to close it would make each dequeue O(n). So nothing moves: ' +
        'the front index moves instead, and when either index runs off the end it continues at 0.',
    );
    t.pointer('front', 0);
    report();

    for (const op of ops) {
      if (op.name === 'enqueue' && op.value !== undefined) {
        if (size === capacity) {
          output.push('full');
          t.line(5)
            .say(
              `enqueue(${String(op.value)}) has nowhere to go: all ${plural(capacity, 'slot')} ` +
                'hold live values. Note that front and rear say nothing about this on their own.',
            )
            .highlight(occupied(), 'error');
          report();
          continue;
        }
        const at = (front + size) % capacity;
        const isWrap = at < front;
        if (isWrap) wrapped = true;
        t.line(6)
          .say(
            isWrap
              ? `enqueue(${String(op.value)}) goes to slot ${String(at)} — past the end of the ` +
                  `array and round to the front of it. Nothing was copied; the modulo did it all. ` +
                  // Wrapping into the last free slot leaves every slot live, which is one block
                  // and no gap — the closing frame says "every slot" of it for the same reason.
                  (size + 1 === capacity
                    ? `That was the last free slot, so every slot is now live: the order still ` +
                      `wraps round to 0, but there is no gap left to see.`
                    : `The live values are now in two runs, which is what "circular" looks like.`)
              : `enqueue(${String(op.value)}) goes to slot ${String(at)}, just past the last one.`,
          )
          .set(at, op.value);
        size++;
        t.pointer('rear', at);
        report();
        continue;
      }

      if (size === 0) {
        output.push('empty');
        t.line(10).say('dequeue() on an empty queue: size is 0, so there is nothing to take.');
        report();
        continue;
      }
      const value = t.get(front);
      output.push(value);
      const wasWrap = front === capacity - 1;
      t.line(11)
        .say(`dequeue() takes ${String(value)} from slot ${String(front)}, the front of the queue.`)
        .highlight([front], 'swap');
      front = (front + 1) % capacity;
      size--;
      t.line(12).say(
        wasWrap
          ? `Front was at the last slot, so it wraps round to 0. The slot just vacated is not ` +
              `cleared and will be overwritten in its turn.`
          : `Front moves on to slot ${String(front)}. The value left behind is out of the queue ` +
              `because front says so, not because anything erased it.`,
      );
      t.pointer('front', front);
      report();
    }

    /**
     * `size` is carried rather than derived because front and rear alone cannot tell a full queue
     * from an empty one: both give front === rear + 1 mod capacity. The alternative is to leave
     * one slot permanently unused, which is the other standard answer.
     */
    // Only one style should describe the live slots on the closing frame.
    t.highlight([], 'swap');
    t.highlight([], 'error');
    t.highlight([], 'sorted');
    t.line(13)
      .say(
        `${plural(size, 'value')} left, held in ${describeRuns(occupied(), capacity)} of a ` +
          `${String(capacity)}-slot array. Front is kept as an index and a size is carried ` +
          'alongside — rear is derived from the two, not stored — because front and rear on their ' +
          'own cannot tell a full queue from an empty one: in both cases they sit in the same ' +
          'relation.',
      )
      .highlight(occupied(), 'found');
    t.auxiliary('queue', 'map', {
      front,
      rear: size === 0 ? '—' : (front + size - 1) % capacity,
      size,
      wrapped: wrapped ? 'yes' : 'no',
    });
    return t.finish();
  },
});

/** True when the live cells are not one contiguous run, which is the wrapped case. */
function splitRun(cells: readonly number[]): boolean {
  for (let i = 1; i < cells.length; i++) {
    if ((cells[i] ?? 0) !== (cells[i - 1] ?? 0) + 1) return true;
  }
  return false;
}

/**
 * A full queue occupies every slot, so although the queue order still wraps there is no gap to
 * see and calling it "two runs" would contradict the picture beside it.
 */
function describeRuns(cells: readonly number[], capacity: number): string {
  if (cells.length === 0) return 'no slots';
  if (cells.length === capacity) return 'every slot';
  return splitRun(cells) ? 'two runs' : 'one run';
}
