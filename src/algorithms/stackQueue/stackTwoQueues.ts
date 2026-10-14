import { plural } from '@/engine/describe';
import { createLinkedSnapshot } from '@/engine/reducers/linked';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { EventMap, PanelEvent } from '@/engine/trace';
import { formatOps, generateOps, parseOps } from './ops';
import type { OpsInput } from './stack';

const source = `class StackFromQueues {
  main: number[] = [];                        // a queue: in at the back, out at the front
  spare: number[] = [];
  push(v: number): void {
    this.main.enqueue(v);                     // O(1)
  }
  pop(): number {
    while (this.main.size > 1)
      this.spare.enqueue(this.main.dequeue()); // shuffle all but the last across
    const v = this.main.dequeue();            // the newest value, alone at the front
    [this.main, this.spare] = [this.spare, this.main];
    return v;                                 // every pop pays this, every time
  }
}
`;

const MAIN = 'main';
const SPARE = 'spare';
const ALLOWED = ['push', 'pop'] as const;

export const stackTwoQueues = defineAlgorithm({
  id: 'stack-two-queues',
  name: 'Stack from two queues',
  category: 'stack-queue',
  structure: 'composite',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['stack', 'queue', 'simulation'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'string',
        key: 'ops',
        label: 'Operations',
        maxLength: 160,
        default: 'push 4, push 8, push 2, pop, push 6, pop, pop',
      },
    ],
  },
  generateInput: (seed) => ({ ops: formatOps(generateOps(seed, ['push'], ['pop'], 9)) }),
  run(input: OpsInput) {
    const ops = parseOps(input.ops, ALLOWED, ['push']);
    const t = CompositeTracer.of(
      [
        {
          name: MAIN,
          kind: 'linked',
          title: 'Queue A',
          state: createLinkedSnapshot([], { mode: 'queue', idPrefix: 'a' }),
        },
        {
          name: SPARE,
          kind: 'linked',
          title: 'Queue B',
          state: createLinkedSnapshot([], { mode: 'queue', idPrefix: 'b' }),
        },
      ],
      { weights: [1, 1] },
    );

    /**
     * The two queues swap roles after each pop, so neither panel is permanently the main one.
     * They are labelled A and B rather than "main" and "spare" for that reason: titling one of
     * them "main" would contradict the picture on every odd-numbered pop, when the values are
     * sitting in the other. Which is currently main is narrated and reported instead.
     */
    let mainPanel = MAIN;
    let sparePanel = SPARE;
    const ev = (panel: string, event: EventMap['linked']): PanelEvent => ({
      name: panel,
      kind: 'linked',
      event,
    });

    let main: { id: string; value: number }[] = [];
    let spare: { id: string; value: number }[] = [];
    const answers: (number | 'empty')[] = [];
    let ids = 0;
    let shuffles = 0;
    let pops = 0;
    /** Cost of each pop paired with the height it was paid at, which is the law of this page. */
    const perPop: { height: number; moved: number }[] = [];

    const enqueue = (
      panel: string,
      queue: { id: string; value: number }[],
      id: string,
      value: number,
    ): PanelEvent[] => {
      const rear = queue.length === 0 ? null : (queue[queue.length - 1]?.id ?? null);
      const events = [
        ev(panel, { type: 'createNode', id, value }),
        ev(panel, { type: 'pointer', name: 'rear', id }),
      ];
      if (rear === null) events.push(ev(panel, { type: 'pointer', name: 'front', id }));
      else events.push(ev(panel, { type: 'link', from: rear, to: id }));
      return events;
    };

    const dequeue = (panel: string, queue: { id: string; value: number }[]): PanelEvent[] => {
      const gone = queue[0];
      if (!gone) return [];
      const next = queue[1]?.id ?? null;
      return [
        ev(panel, { type: 'pointer', name: 'front', id: next }),
        ...(next === null ? [ev(panel, { type: 'pointer', name: 'rear', id: null })] : []),
        ev(panel, { type: 'deleteNode', id: gone.id }),
      ];
    };

    t.line(4)
      .say(
        'A queue hands back its oldest value and a stack wants its newest, so the simulation ' +
          'has to reach past everything else to get at it. Pushing is easy: join the back of ' +
          'the queue. Popping is where the cost is. The two queues take turns being the main ' +
          'one, which is why they are labelled A and B rather than by the role they happen to ' +
          'hold.',
      )
      // Emitted, not merely armed: the first operation arms its own step before anything has
      // been emitted, so this opening was discarded unread.
      .note('two queues, one stack');

    for (const op of ops) {
      if (op.name === 'push' && op.value !== undefined) {
        const id = `n${String(ids++)}`;
        t.line(5)
          .say(`push(${String(op.value)}): join the back of the main queue. Nothing else moves.`)
          .panels(...enqueue(mainPanel, main, id, op.value));
        main.push({ id, value: op.value });
        continue;
      }

      if (main.length === 0) {
        answers.push('empty');
        t.line(8).say('pop() with nothing pushed.');
        t.auxiliary('log', 'array', answers.slice());
        continue;
      }

      pops++;
      const heightBefore = main.length;
      let movedThisPop = 0;
      if (main.length > 1) {
        t.line(8)
          .say(
            `pop() has to reach the value at the back, and a queue only gives up its front. ` +
              `So move the other ${plural(main.length - 1, 'value')} across to the spare ` +
              'queue, one at a time, until the one we want is the only thing left.',
          )
          // Emitted, not merely armed: the first value moving across arms its own step, so the
          // sentence explaining why a pop costs a whole pass was never read.
          .note('reach past the rest');
      }
      while (main.length > 1) {
        const moved = main.shift();
        if (!moved) break;
        shuffles++;
        movedThisPop++;
        t.line(9)
          .say(`Move ${String(moved.value)} across; it is not the one we want.`)
          .panels(
            ...dequeue(mainPanel, [moved, ...main]),
            ...enqueue(sparePanel, spare, `n${String(ids++)}`, moved.value),
          );
        spare.push({ id: `n${String(ids - 1)}`, value: moved.value });
      }

      perPop.push({ height: heightBefore, moved: movedThisPop });
      const last = main.shift();
      const value = last?.value ?? 0;
      answers.push(value);
      t.line(10)
        .say(
          `${String(value)} is alone at the front now, so dequeuing it returns the newest value ` +
            '— which is what pop had to mean.',
        )
        .panels(...dequeue(mainPanel, last ? [last] : []));

      // The queues swap roles: what was spare is now main.
      [main, spare] = [spare, main];
      [mainPanel, sparePanel] = [sparePanel, mainPanel];
      t.line(11).say(
        `The queue that was spare now holds everything else, in the right order, so it becomes ` +
          `the main one — that is queue ${mainPanel === MAIN ? 'A' : 'B'} from here — and the ` +
          'empty one becomes the spare. No values were copied to do it; only the names changed.',
      );
      t.auxiliary('log', 'array', answers.slice());
    }

    /**
     * The contrast with the two-stacks queue is the point of the page. There, each value moves
     * at most once ever, so the cost amortises. Here every pop shuffles the whole structure
     * again, and nothing about having paid once makes the next pop cheaper.
     */
    t.line(4)
      .say(
        `${plural(pops, 'pop')} cost ${plural(shuffles, 'shuffle')} between the queues — each ` +
          'pop moving everything except the value it wants, so exactly its height minus one. ' +
          'Unlike the two-stacks queue this does not amortise: a value moved for one pop is moved ' +
          'again for the next, so the work is O(n) per pop however the operations are ordered. ' +
          'Two stacks make a queue cheaply; two queues make a stack expensively.',
      )
      .panels();
    t.auxiliary('log', 'array', answers.slice());
    /**
     * The per-pop cost is reported rather than an average. An average over a short, pop-heavy run
     * can land on 1.00, which is exactly the figure the two-stacks queue reports for a completely
     * different reason — and a reader comparing the two panels would conclude they cost the same.
     * Every pop here moves the height minus one, and that never stops being true.
     */
    const dearest = perPop.reduce<{ height: number; moved: number } | null>(
      (worst, p) => (worst === null || p.moved > worst.moved ? p : worst),
      null,
    );
    t.auxiliary('cost', 'map', {
      pops,
      shuffles,
      // Reduced without a seed: a run whose every pop happened at height 1 moved nothing,
      // so a {height: 0, moved: 0} seed would never be beaten and would publish a height
      // this page cannot reach — a pop at height 0 reports 'empty' and is not recorded.
      'dearest pop':
        dearest === null ? '—' : `${String(dearest.moved)} at height ${String(dearest.height)}`,
      'holding the stack': mainPanel === MAIN ? 'queue A' : 'queue B',
    });
    return t.finish();
  },
});
