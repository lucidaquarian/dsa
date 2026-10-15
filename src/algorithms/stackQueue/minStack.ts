import { plural } from '@/engine/describe';
import { createLinkedSnapshot } from '@/engine/reducers/linked';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { EventMap, PanelEvent } from '@/engine/trace';
import { formatOps, generateOps, parseOps } from './ops';
import type { OpsInput } from './stack';

const source = `class MinStack {
  values: number[] = [];
  minima: number[] = [];                      // running minimum, one per value
  push(v: number): void {
    this.values.push(v);
    const best = this.minima.length === 0 ? v : Math.min(v, this.top(this.minima));
    this.minima.push(best);                   // what the minimum is, with v on top
  }
  pop(): number {
    this.minima.pop();                        // both come off together
    return this.values.pop();
  }
  getMin(): number {
    return this.top(this.minima);             // no scan, ever
  }
}
`;

const VALUES = 'values';
const MINIMA = 'minima';
const ALLOWED = ['push', 'pop', 'getmin'] as const;

export const minStack = defineAlgorithm({
  id: 'min-stack',
  name: 'Min-stack',
  category: 'stack-queue',
  structure: 'composite',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(n)' },
  tags: ['stack', 'augmented', 'constant-time-query'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'string',
        key: 'ops',
        label: 'Operations',
        maxLength: 160,
        default: 'push 5, push 2, getmin, push 8, push 1, getmin, pop, pop, getmin',
      },
    ],
  },
  generateInput: (seed) => ({ ops: formatOps(generateOps(seed, ['push'], ['pop', 'getmin'])) }),
  run(input: OpsInput) {
    const ops = parseOps(input.ops, ALLOWED, ['push']);
    const t = CompositeTracer.of(
      [
        {
          name: VALUES,
          kind: 'linked',
          title: 'The stack',
          state: createLinkedSnapshot([], { mode: 'stack', idPrefix: 'v' }),
        },
        {
          name: MINIMA,
          kind: 'linked',
          title: 'Minimum, at each depth',
          state: createLinkedSnapshot([], { mode: 'stack', idPrefix: 'm' }),
        },
      ],
      { weights: [1, 1] },
    );
    const v = (event: EventMap['linked']): PanelEvent => ({ name: VALUES, kind: 'linked', event });
    const m = (event: EventMap['linked']): PanelEvent => ({ name: MINIMA, kind: 'linked', event });

    const values: number[] = [];
    const minima: number[] = [];
    const answers: (number | 'empty')[] = [];
    let counter = 0;

    t.line(3).say(
      'Reporting the smallest value in a stack looks like it needs a scan, and keeping it in a ' +
        'single variable does not survive a pop — once the minimum is removed, what the new one ' +
        'is has been forgotten. So remember one minimum per value: the second stack holds, at ' +
        'every depth, what the smallest value was when that depth was reached.',
    );
    t.auxiliary('log', 'array', answers.slice());

    for (const op of ops) {
      if (op.name === 'push' && op.value !== undefined) {
        const value = op.value;
        // The minimum already recorded at the depth below, hoisted out so the narration can tell
        // a strict improvement from a tie. `best === value` cannot: it is true of both.
        const below = minima.length === 0 ? null : (minima[minima.length - 1] ?? value);
        const best = below === null ? value : Math.min(value, below);
        const vid = `v${String(counter)}`;
        const mid = `m${String(counter)}`;
        counter++;
        t.line(6)
          .say(
            below === null
              ? `push(${String(value)}) onto an empty stack, so ${String(value)} is also the minimum.`
              : value < below
                ? `push(${String(value)}): smaller than the ${String(below)} below, so it becomes ` +
                  'the new minimum.'
                : value === below
                  ? `push(${String(value)}): ties the ${String(below)} below, so the minimum is ` +
                    'unchanged. It is recorded again at this depth, so popping this copy does ' +
                    'not lose it.'
                  : `push(${String(value)}): the minimum stays ${String(best)}, which is recorded ` +
                    'again at this depth rather than looked up later.',
          )
          .panels(
            m({ type: 'highlightNode', ids: [], style: 'found' }),
            v({ type: 'createNode', id: vid, value }),
            m({ type: 'createNode', id: mid, value: best }),
          );
        const vTop = values.length === 0 ? null : `v${String(counter - 2)}`;
        const mTop = minima.length === 0 ? null : `m${String(counter - 2)}`;
        t.line(7).panels(
          v({ type: 'link', from: vid, to: vTop }),
          m({ type: 'link', from: mid, to: mTop }),
          v({ type: 'pointer', name: 'top', id: vid }),
          m({ type: 'pointer', name: 'top', id: mid }),
        );
        values.push(value);
        minima.push(best);
        continue;
      }

      if (op.name === 'getmin') {
        if (minima.length === 0) {
          answers.push('empty');
          t.line(14).say('getMin() on an empty stack: there is no minimum to report.');
          t.auxiliary('log', 'array', answers.slice());
          continue;
        }
        const best = minima[minima.length - 1] ?? 0;
        answers.push(best);
        t.line(14)
          .say(
            `getMin() reads the top of the second stack: ${String(best)}. Nothing is scanned and ` +
              'nothing moves — the answer was worked out when that value was pushed.',
          )
          .panels(m({ type: 'highlightNode', ids: [`m${String(counter - 1)}`], style: 'found' }));
        t.auxiliary('log', 'array', answers.slice());
        continue;
      }

      if (values.length === 0) {
        answers.push('empty');
        t.line(9).say('pop() on an empty stack.');
        t.auxiliary('log', 'array', answers.slice());
        continue;
      }
      const value = values.pop() ?? 0;
      minima.pop();
      answers.push(value);
      const vid = `v${String(counter - 1)}`;
      const mid = `m${String(counter - 1)}`;
      counter--;
      const vTop = values.length === 0 ? null : `v${String(counter - 1)}`;
      const mTop = minima.length === 0 ? null : `m${String(counter - 1)}`;
      t.line(10)
        .say(
          `pop() returns ${String(value)}, and the matching minimum comes off with it. That is ` +
            'what makes the answer survive: the record below was never overwritten.',
        )
        .panels(
          m({ type: 'highlightNode', ids: [], style: 'found' }),
          v({ type: 'pointer', name: 'top', id: vTop }),
          m({ type: 'pointer', name: 'top', id: mTop }),
          v({ type: 'deleteNode', id: vid }),
          m({ type: 'deleteNode', id: mid }),
        );
      t.auxiliary('log', 'array', answers.slice());
    }

    t.line(3)
      .say(
        `${plural(values.length, 'value')} left. Every operation was O(1), bought with a second ` +
          'stack of the same height — the space is the price of never scanning. Pushing a ' +
          'minimum only when it ties or beats the current one saves most of that space, at the ' +
          'cost of a comparison when popping.',
      )
      .panels(
        m({
          type: 'highlightNode',
          ids: minima.length === 0 ? [] : [`m${String(counter - 1)}`],
          style: 'found',
        }),
      );
    t.auxiliary('log', 'array', answers.slice());
    t.auxiliary('state', 'map', {
      height: values.length,
      minimum: minima.length === 0 ? '—' : (minima[minima.length - 1] ?? 0),
    });
    return t.finish();
  },
});
