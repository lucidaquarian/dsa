import { describe, expect, it } from 'vitest';
import { minStack } from '@/algorithms/stackQueue/minStack';
import { parseOps } from '@/algorithms/stackQueue/ops';
import { queueTwoStacks } from '@/algorithms/stackQueue/queueTwoStacks';
import { stackTwoQueues } from '@/algorithms/stackQueue/stackTwoQueues';
import type { CompositeSnapshot, Trace } from '@/engine/trace';

const last = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots.at(-1) ?? trace.initial;

const aux = (trace: Trace<'composite'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const log = (trace: Trace<'composite'>): unknown[] => {
  const state = last(trace).auxiliary.log?.state;
  return Array.isArray(state) ? state : [];
};

describe('Min-stack', () => {
  /** A plain stack with a scan for the minimum: correct by construction, and O(n) per query. */
  function reference(opsText: string): (number | 'empty')[] {
    const stack: number[] = [];
    const out: (number | 'empty')[] = [];
    for (const op of parseOps(opsText, ['push', 'pop', 'getmin'], ['push'])) {
      if (op.name === 'push' && op.value !== undefined) stack.push(op.value);
      else if (op.name === 'pop') out.push(stack.pop() ?? 'empty');
      else out.push(stack.length === 0 ? 'empty' : Math.min(...stack));
    }
    return out;
  }

  it('answers exactly as a scan of the whole stack would, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = minStack.generateInput(seed);
      expect(log(minStack.run(input)), `seed ${seed}`).toEqual(reference(input.ops));
    }
  });

  /**
   * The case a single min variable gets wrong: pop the minimum and the next smallest has to
   * reappear. Nothing recomputes it, so it must have been recorded on the way in.
   */
  it('recovers the previous minimum when the smallest value is popped', () => {
    const trace = minStack.run({ ops: 'push 5, push 2, getmin, pop, getmin' });
    expect(log(trace)).toEqual([2, 2, 5]);
  });

  it('keeps the two stacks the same height at every step', () => {
    const trace = minStack.run(minStack.generateInput(5));
    for (const snapshot of trace.snapshots) {
      const heights = snapshot.panels.map((p) => {
        const nodes: unknown = (p.state as { nodes?: unknown }).nodes;
        return typeof nodes === 'object' && nodes !== null ? Object.keys(nodes).length : 0;
      });
      expect(heights[0], 'values vs minima').toBe(heights[1]);
    }
  });

  it('reports the running minimum and copes with an empty stack', () => {
    expect(aux(minStack.run({ ops: 'push 9, push 4, push 7' }), 'state').minimum).toBe(4);
    expect(log(minStack.run({ ops: 'getmin, pop' }))).toEqual(['empty', 'empty']);
  });
});

describe('Queue from two stacks', () => {
  function reference(opsText: string): (number | 'empty')[] {
    const queue: number[] = [];
    const out: (number | 'empty')[] = [];
    for (const op of parseOps(opsText, ['enqueue', 'dequeue'], ['enqueue'])) {
      if (op.name === 'enqueue' && op.value !== undefined) queue.push(op.value);
      else out.push(queue.shift() ?? 'empty');
    }
    return out;
  }

  it('comes out in arrival order, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = queueTwoStacks.generateInput(seed);
      expect(log(queueTwoStacks.run(input)), `seed ${seed}`).toEqual(reference(input.ops));
    }
  });

  /**
   * The amortised bound, checked as a bound rather than on one lucky input: whatever the order
   * of operations, no value is ever moved between the stacks more than once.
   */
  it('never moves a value across twice, on any seed', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const cost = aux(queueTwoStacks.run(queueTwoStacks.generateInput(seed)), 'cost');
      expect(Number(cost.moves), `seed ${seed}`).toBeLessThanOrEqual(Number(cost.arrived));
    }
  });

  it('tips only when the outbox has run dry, so a run of dequeues is free', () => {
    const trace = queueTwoStacks.run({
      ops: 'enqueue 1, enqueue 2, enqueue 3, dequeue, dequeue, dequeue',
    });
    expect(log(trace)).toEqual([1, 2, 3]);
    // Three values, tipped across once between them, not once per dequeue.
    expect(aux(trace, 'cost').moves).toBe(3);
  });

  it('interleaves arrivals and departures correctly', () => {
    expect(
      log(queueTwoStacks.run({ ops: 'enqueue 1, dequeue, enqueue 2, enqueue 3, dequeue' })),
    ).toEqual([1, 2]);
    expect(log(queueTwoStacks.run({ ops: 'dequeue, enqueue 5, dequeue, dequeue' }))).toEqual([
      'empty',
      5,
      'empty',
    ]);
  });
});

describe('Stack from two queues', () => {
  function reference(opsText: string): (number | 'empty')[] {
    const stack: number[] = [];
    const out: (number | 'empty')[] = [];
    for (const op of parseOps(opsText, ['push', 'pop'], ['push'])) {
      if (op.name === 'push' && op.value !== undefined) stack.push(op.value);
      else out.push(stack.pop() ?? 'empty');
    }
    return out;
  }

  it('comes out newest first, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = stackTwoQueues.generateInput(seed);
      expect(log(stackTwoQueues.run(input)), `seed ${seed}`).toEqual(reference(input.ops));
    }
  });

  /**
   * The contrast the row exists for. Every pop shuffles everything else again, so the cost is
   * one shuffle per value still held — it never amortises away, however the operations run.
   */
  it('shuffles the whole structure on every pop, unlike the two-stacks queue', () => {
    const trace = stackTwoQueues.run({ ops: 'push 1, push 2, push 3, pop, pop, pop' });
    expect(log(trace)).toEqual([3, 2, 1]);
    // Heights 3, 2 and 1 when each pop runs, so 2 + 1 + 0 moves.
    expect(aux(trace, 'cost').shuffles).toBe(3);
    expect(aux(trace, 'cost').pops).toBe(3);
  });

  it('costs more per pop than the two-stacks queue costs per value, on the same run', () => {
    const pushes = 'push 1, push 2, push 3, push 4, pop, pop, pop, pop';
    const asStack = aux(stackTwoQueues.run({ ops: pushes }), 'cost');
    const asQueue = aux(
      queueTwoStacks.run({ ops: pushes.replace(/push/g, 'enqueue').replace(/pop/g, 'dequeue') }),
      'cost',
    );
    expect(Number(asStack.shuffles)).toBeGreaterThan(Number(asQueue.moves));
  });

  it('copes with popping an empty stack and with a single value', () => {
    expect(log(stackTwoQueues.run({ ops: 'pop, push 7, pop, pop' }))).toEqual([
      'empty',
      7,
      'empty',
    ]);
  });
});

describe('all three pages', () => {
  it.each([
    ['Min-stack', minStack],
    ['Queue from two stacks', queueTwoStacks],
    ['Stack from two queues', stackTwoQueues],
  ])('%s is deterministic', (_name, meta) => {
    const input = meta.generateInput(4);
    expect(meta.run(input)).toEqual(meta.run(input));
  });
});

describe('what the min-stack marks', () => {
  const minimaMarks = (
    snapshot: CompositeSnapshot,
  ): { marked: string[]; top: string | undefined; nodes: Record<string, { value: unknown }> } => {
    const panel = snapshot.panels.find((p) => p.name === 'minima');
    const state = panel?.state as {
      nodes?: Record<string, { value: unknown }>;
      pointers?: Record<string, string>;
      highlights?: { ids: string[]; style: string }[];
    };
    return {
      marked: (state.highlights ?? []).filter((h) => h.style === 'found').flatMap((h) => h.ids),
      top: state.pointers?.top,
      nodes: state.nodes ?? {},
    };
  };

  /**
   * getMin highlights the record it read. That marker must not outlive the answer: after a later
   * push or pop the minimum sits at a different depth, and a marker left behind points at a value
   * that is no longer the answer. Checked on every frame, not just the last — the stale marker
   * this was written for was visible mid-playback and gone again by the end.
   */
  it('never leaves the marker on anything but the current minimum, on any frame', () => {
    for (const ops of [
      'push 5, getmin, push 2, push 9',
      'push 3, push 1, getmin, pop, getmin, push 8',
      'push 4, getmin, pop, push 6, push 2, getmin, pop',
    ]) {
      const trace = minStack.run({ ops });
      trace.snapshots.forEach((snapshot, i) => {
        const { marked, top } = minimaMarks(snapshot);
        for (const id of marked) {
          expect(id, `${ops} @ frame ${String(i)}`).toBe(top);
        }
      });
    }
  });

  it('closes on the current minimum rather than whichever one was last queried', () => {
    const { marked, nodes } = minimaMarks(
      last(minStack.run({ ops: 'push 5, getmin, push 2, push 9' })),
    );
    expect(marked).toHaveLength(1);
    expect(Number(nodes[marked[0] ?? '']?.value)).toBe(2);
  });
});

describe('the cost the two-queues stack actually pays', () => {
  /**
   * An average can coincide: on a short pop-heavy run "shuffles per pop" lands on 1.00, which is
   * also what the two-stacks queue reports for a quite different reason. The law that separates
   * them is per-pop — every pop here moves everything else, so its cost is the height it was paid
   * at, minus one. Summed, that is what the shuffle total has to be.
   */
  it('pays the height minus one on every pop, so the total follows the heights', () => {
    for (const ops of [
      'push 1, push 2, push 3, push 4, pop, pop, pop, pop',
      'push 1, pop, push 2, push 3, pop, push 4, pop, pop',
      'push 1, push 2, push 3, pop, push 4, push 5, pop, pop',
    ]) {
      const stack: number[] = [];
      let expected = 0;
      for (const op of parseOps(ops, ['push', 'pop'], ['push'])) {
        if (op.name === 'push' && op.value !== undefined) stack.push(op.value);
        else if (stack.length > 0) {
          expected += stack.length - 1;
          stack.pop();
        }
      }
      expect(aux(stackTwoQueues.run({ ops }), 'cost').shuffles, ops).toBe(expected);
    }
  });

  it('states the per-pop law in the narration, where it cannot be mistaken for an average', () => {
    const trace = stackTwoQueues.run({ ops: 'push 1, push 2, push 3, pop' });
    const closing = trace.events.filter((e) => typeof e.message === 'string').at(-1)?.message ?? '';
    expect(closing).toContain('its height minus one');
  });

  it('names the dearest pop with the height it was paid at', () => {
    const cost = aux(
      stackTwoQueues.run({ ops: 'push 1, push 2, push 3, push 4, pop, pop' }),
      'cost',
    );
    expect(cost['dearest pop']).toBe('3 at height 4');
  });
});

describe('which queue holds the stack', () => {
  /**
   * The two queues swap roles on every pop, so a panel titled "main" would be wrong half the
   * time. They are labelled A and B, and the page reports which currently holds the values —
   * that report has to match where the values actually are.
   */
  it('names the panel the values are really in', () => {
    for (const ops of [
      'push 1, push 2, pop',
      'push 1, push 2, pop, push 3, pop',
      'push 1, push 2',
    ]) {
      const trace = stackTwoQueues.run({ ops });
      const snapshot = last(trace);
      const holder: unknown = aux(trace, 'cost')['holding the stack'];
      const named = typeof holder === 'string' ? holder : '';
      const heights = new Map(
        snapshot.panels.map((p) => {
          const nodes: unknown = (p.state as { nodes?: unknown }).nodes;
          const count = typeof nodes === 'object' && nodes !== null ? Object.keys(nodes).length : 0;
          return [p.title, count];
        }),
      );
      const expected = (heights.get('Queue A') ?? 0) > 0 ? 'queue A' : 'queue B';
      if ((heights.get('Queue A') ?? 0) + (heights.get('Queue B') ?? 0) > 0) {
        expect(named, ops).toBe(expected);
      }
    }
  });
});
