import { describe, expect, it } from 'vitest';
import { generateWrappingOps } from '@/algorithms/stackQueue/arrayOps';
import { parseOps } from '@/algorithms/stackQueue/ops';
import { queueCircular } from '@/algorithms/stackQueue/queueCircular';
import { stackArray } from '@/algorithms/stackQueue/stackArray';
import type { ArraySnapshot, Trace } from '@/engine/trace';

const last = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'array'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const cells = (snapshot: ArraySnapshot): number[] => snapshot.elements.map((e) => e.value);

/** The slots the final frame says are live. */
const live = (snapshot: ArraySnapshot): number[] =>
  (snapshot.highlights ?? [])
    .filter((h) => h.style === 'sorted' || h.style === 'found')
    .flatMap((h) => h.indices)
    .sort((a, b) => a - b);

/** A plain model of a stack, sharing nothing with the page. */
function referenceStack(opsText: string, capacity: number): number[] {
  const stack: number[] = [];
  for (const op of parseOps(opsText, ['push', 'pop', 'peek'], ['push'])) {
    if (op.name === 'push' && op.value !== undefined) {
      if (stack.length < capacity) stack.push(op.value);
    } else if (op.name === 'pop') stack.pop();
  }
  return stack;
}

/** A plain model of a queue, using a real array rather than indices into a fixed one. */
function referenceQueue(opsText: string, capacity: number): number[] {
  const queue: number[] = [];
  for (const op of parseOps(opsText, ['enqueue', 'dequeue'], ['enqueue'])) {
    if (op.name === 'enqueue' && op.value !== undefined) {
      if (queue.length < capacity) queue.push(op.value);
    } else queue.shift();
  }
  return queue;
}

describe('Stack on an array', () => {
  it('holds what a plain stack would, in the slots below top, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = stackArray.generateInput(seed);
      const snapshot = last(stackArray.run(input));
      const expected = referenceStack(input.ops, input.capacity);
      const top = Number(panel(stackArray.run(input), 'state').top);
      expect(top, `seed ${seed}`).toBe(expected.length);
      expect(cells(snapshot).slice(0, top), `seed ${seed}`).toEqual(expected);
    }
  });

  /**
   * The page makes a point of popping without erasing, so the value must genuinely still be in
   * the slot afterwards. A page that quietly cleared it would contradict its own narration.
   */
  it('leaves a popped value in its slot, above top', () => {
    const trace = stackArray.run({ ops: 'push 3, push 7, pop', capacity: 4 });
    expect(cells(last(trace))[1]).toBe(7);
    expect(panel(trace, 'state').top).toBe(1);
  });

  it('refuses to push past capacity rather than growing', () => {
    const trace = stackArray.run({ ops: 'push 1, push 2, push 3, push 4', capacity: 3 });
    expect(panel(trace, 'state').top).toBe(3);
    expect(cells(last(trace)).slice(0, 3)).toEqual([1, 2, 3]);
    expect(panel(trace, 'state').spare).toBe(0);
  });

  it('copes with popping and peeking an empty stack', () => {
    const trace = stackArray.run({ ops: 'pop, peek, push 5, pop, pop', capacity: 3 });
    expect(panel(trace, 'state').top).toBe(0);
  });

  it('marks exactly the slots below top as live on the last frame', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = stackArray.generateInput(seed);
      const trace = stackArray.run(input);
      const top = Number(panel(trace, 'state').top);
      expect(live(last(trace)), `seed ${seed}`).toEqual(Array.from({ length: top }, (_, i) => i));
    }
  });
});

describe('Circular queue on an array', () => {
  it('holds what a plain queue would, read from front, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = queueCircular.generateInput(seed);
      const trace = queueCircular.run(input);
      const state = panel(trace, 'queue');
      const front = Number(state.front);
      const size = Number(state.size);
      const values = Array.from(
        { length: size },
        (_, i) => cells(last(trace))[(front + i) % input.capacity] ?? 0,
      );
      expect(values, `seed ${seed}`).toEqual(referenceQueue(input.ops, input.capacity));
    }
  });

  /** The page exists to show the wrap, so every generated run has to produce one. */
  it('actually wraps on every seed it generates', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = queueCircular.generateInput(seed);
      expect(panel(queueCircular.run(input), 'queue').wrapped, `seed ${seed}`).toBe('yes');
    }
  });

  it('leaves the live values in two runs once it has wrapped round', () => {
    const trace = queueCircular.run({
      ops: 'enqueue 1, enqueue 2, enqueue 3, enqueue 4, dequeue, dequeue, enqueue 5, enqueue 6',
      capacity: 4,
    });
    const state = panel(trace, 'queue');
    expect(state.front).toBe(2);
    expect(state.size).toBe(4);
    expect(state.wrapped).toBe('yes');
    // 3 and 4 at the end, 5 and 6 wrapped round to the start.
    expect(cells(last(trace))).toEqual([5, 6, 3, 4]);
  });

  it('never moves a value that is already in the array', () => {
    const trace = queueCircular.run(queueCircular.generateInput(3));
    const writes = trace.events.filter((e) => e.type === 'set');
    // One write per accepted enqueue and never any other: a dequeue must not shuffle.
    const enqueued = trace.events.filter(
      (e) => e.type === 'set' && typeof e.value === 'number',
    ).length;
    expect(writes).toHaveLength(enqueued);
  });

  it('refuses to enqueue into a full queue, and to dequeue from an empty one', () => {
    const full = queueCircular.run({
      ops: 'enqueue 1, enqueue 2, enqueue 3, enqueue 4',
      capacity: 3,
    });
    expect(panel(full, 'queue').size).toBe(3);
    const empty = queueCircular.run({ ops: 'dequeue, enqueue 9, dequeue, dequeue', capacity: 3 });
    expect(panel(empty, 'queue').size).toBe(0);
  });
});

describe('both pages', () => {
  it('are deterministic', () => {
    const s = stackArray.generateInput(4);
    expect(stackArray.run(s)).toEqual(stackArray.run(s));
    const q = queueCircular.generateInput(4);
    expect(queueCircular.run(q)).toEqual(queueCircular.run(q));
  });

  it('the wrapping generator produces a wrap for every capacity it is asked for', () => {
    for (let capacity = 3; capacity <= 10; capacity++) {
      const ops = generateWrappingOps(capacity, capacity);
      expect(panel(queueCircular.run({ ops, capacity }), 'queue').wrapped, `cap ${capacity}`).toBe(
        'yes',
      );
    }
  });
});

describe('what the closing frame says about the shape', () => {
  const message = (trace: Trace<'array'>): string =>
    trace.events.filter((e) => typeof e.message === 'string').at(-1)?.message ?? '';

  /**
   * A full queue occupies every slot, so there is no gap to see even though the queue order
   * still wraps. Describing that as "two runs" would contradict the picture beside it.
   */
  it('calls a full queue every slot, not two runs', () => {
    const full = queueCircular.run({
      ops: 'enqueue 1, enqueue 2, enqueue 3, dequeue, enqueue 4, enqueue 5',
      capacity: 3,
    });
    expect(panel(full, 'queue').size).toBe(3);
    expect(message(full)).toContain('every slot');
    expect(message(full)).not.toContain('two runs');
  });

  it('calls a wrapped part-full queue two runs, and an unwrapped one a single run', () => {
    const wrapped = queueCircular.run({
      ops: 'enqueue 1, enqueue 2, enqueue 3, enqueue 4, dequeue, dequeue, enqueue 5',
      capacity: 4,
    });
    expect(message(wrapped)).toContain('two runs');
    const plainRun = queueCircular.run({ ops: 'enqueue 1, enqueue 2', capacity: 4 });
    expect(message(plainRun)).toContain('one run');
  });
});
