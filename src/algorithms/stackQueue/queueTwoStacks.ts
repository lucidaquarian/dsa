import { plural } from '@/engine/describe';
import { createLinkedSnapshot } from '@/engine/reducers/linked';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { EventMap, PanelEvent } from '@/engine/trace';
import { formatOps, generateOps, parseOps } from './ops';
import type { OpsInput } from './stack';

const source = `class QueueFromStacks {
  inbox: number[] = [];                       // arrivals land here
  outbox: number[] = [];                      // departures come from here
  enqueue(v: number): void {
    this.inbox.push(v);                       // always O(1)
  }
  dequeue(): number {
    if (this.outbox.length === 0) {
      while (this.inbox.length > 0)
        this.outbox.push(this.inbox.pop());    // reversed exactly once
    }
    return this.outbox.pop();
  }
}
`;

const IN = 'inbox';
const OUT = 'outbox';
const ALLOWED = ['enqueue', 'dequeue'] as const;

export const queueTwoStacks = defineAlgorithm({
  id: 'queue-two-stacks',
  name: 'Queue from two stacks',
  category: 'stack-queue',
  structure: 'composite',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['queue', 'stack', 'amortised'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'string',
        key: 'ops',
        label: 'Operations',
        maxLength: 160,
        default: 'enqueue 3, enqueue 7, enqueue 1, dequeue, dequeue, enqueue 9, dequeue, dequeue',
      },
    ],
  },
  generateInput: (seed) => ({
    ops: formatOps(generateOps(seed, ['enqueue'], ['dequeue'], 10)),
  }),
  run(input: OpsInput) {
    const ops = parseOps(input.ops, ALLOWED, ['enqueue']);
    const t = CompositeTracer.of(
      [
        {
          name: IN,
          kind: 'linked',
          title: 'Inbox (arrivals)',
          state: createLinkedSnapshot([], { mode: 'stack', idPrefix: 'i' }),
        },
        {
          name: OUT,
          kind: 'linked',
          title: 'Outbox (departures)',
          state: createLinkedSnapshot([], { mode: 'stack', idPrefix: 'o' }),
        },
      ],
      { weights: [1, 1] },
    );
    const i = (event: EventMap['linked']): PanelEvent => ({ name: IN, kind: 'linked', event });
    const o = (event: EventMap['linked']): PanelEvent => ({ name: OUT, kind: 'linked', event });

    const inbox: number[] = [];
    const outbox: number[] = [];
    const answers: (number | 'empty')[] = [];
    let moves = 0;
    let enqueued = 0;

    const inTop = (): string | null => (inbox.length === 0 ? null : `i${String(inbox.length - 1)}`);
    const outTop = (): string | null =>
      outbox.length === 0 ? null : `o${String(outbox.length - 1)}`;

    t.line(3)
      .say(
        'A stack reverses what goes through it, so two of them put the order back. Arrivals go ' +
          'onto the inbox. Departures come off the outbox, which is filled by tipping the whole ' +
          'inbox into it — and that single tip is what turns last-in-first-out into ' +
          'first-in-first-out.',
      )
      // Emitted, not merely armed: the first operation arms its own step before anything has
      // been emitted, so this opening was discarded unread.
      .note('two stacks, one queue');

    for (const op of ops) {
      if (op.name === 'enqueue' && op.value !== undefined) {
        const id = `i${String(inbox.length)}`;
        const below = inTop();
        enqueued++;
        t.line(5)
          .say(`enqueue(${String(op.value)}): straight onto the inbox, and nothing else happens.`)
          .panels(
            i({ type: 'createNode', id, value: op.value }),
            i({ type: 'link', from: id, to: below }),
            i({ type: 'pointer', name: 'top', id }),
          );
        inbox.push(op.value);
        continue;
      }

      if (inbox.length === 0 && outbox.length === 0) {
        answers.push('empty');
        t.line(12).say('dequeue() with both stacks empty: there is nothing waiting.');
        t.auxiliary('log', 'array', answers.slice());
        continue;
      }

      if (outbox.length === 0) {
        t.line(8)
          .say(
            `The outbox is empty, so tip the inbox into it: ${plural(inbox.length, 'value')} ` +
              'to move. Popping them off the inbox and pushing them on to the outbox reverses ' +
              'them, which puts the oldest on top where a dequeue can reach it.',
          )
          // Emitted, not merely armed: the first value moving across arms its own step, so the
          // sentence explaining why the tip happens at all was never read.
          .note('tip the inbox across');
        while (inbox.length > 0) {
          const value = inbox.pop() ?? 0;
          const from = `i${String(inbox.length)}`;
          const to = `o${String(outbox.length)}`;
          const below = outTop();
          moves++;
          t.line(10)
            .say(`Move ${String(value)} across.`)
            .panels(
              i({ type: 'pointer', name: 'top', id: inTop() }),
              i({ type: 'deleteNode', id: from }),
              o({ type: 'createNode', id: to, value }),
              o({ type: 'link', from: to, to: below }),
              o({ type: 'pointer', name: 'top', id: to }),
            );
          outbox.push(value);
        }
      }

      const value = outbox.pop() ?? 0;
      answers.push(value);
      const id = `o${String(outbox.length)}`;
      t.line(12)
        .say(
          `dequeue() returns ${String(value)} — the oldest value, straight off the top of the ` +
            'outbox. While the outbox has anything in it, dequeuing costs nothing extra.',
        )
        .panels(o({ type: 'pointer', name: 'top', id: outTop() }), o({ type: 'deleteNode', id }));
      t.auxiliary('log', 'array', answers.slice());
    }

    /**
     * The amortised claim made concrete. Each value is pushed to the inbox once, moved across at
     * most once, and popped off the outbox at most once, so the total work is bounded by three
     * times the number of arrivals however the operations are interleaved. One dequeue can cost
     * O(n); a run of them cannot.
     */
    t.line(3)
      .say(
        `${plural(enqueued, 'value')} arrived and ${plural(moves, 'move')} were made between the ` +
          'stacks — never more than one per value, whatever the order of operations. That is why ' +
          'this is O(1) amortised rather than merely O(n) worst case: the expensive tip pays for ' +
          'all the cheap dequeues that follow it, and no value is ever moved twice.',
      )
      .panels();
    t.auxiliary('log', 'array', answers.slice());
    t.auxiliary('cost', 'map', {
      arrived: enqueued,
      moves,
      'moves per value': enqueued === 0 ? '—' : (moves / enqueued).toFixed(2),
      waiting: inbox.length + outbox.length,
    });
    return t.finish();
  },
});
