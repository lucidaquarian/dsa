import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { formatOps, generateOps, parseOps } from './ops';
import type { OpsInput } from './stack';

const source = `class Queue {
  front: Node | null = null;
  rear: Node | null = null;
  enqueue(value: number): void {
    const node = new Node(value);
    if (this.rear === null) this.front = node;
    else this.rear.next = node;
    this.rear = node;
  }
  dequeue(): number | undefined {
    if (this.front === null) return undefined;
    const value = this.front.value;
    this.front = this.front.next;
    if (this.front === null) this.rear = null;
    return value;
  }
  peek(): number | undefined {
    return this.front?.value;
  }
}
`;

const ALLOWED = ['enqueue', 'dequeue', 'peek'] as const;

export const queueOperations = defineAlgorithm({
  id: 'queue-operations',
  name: 'Queue: enqueue, dequeue, peek',
  category: 'stack-queue',
  structure: 'linked',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(n)' },
  tags: ['queue', 'FIFO', 'linked'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'string',
        key: 'ops',
        label: 'Operations',
        maxLength: 160,
        default: 'enqueue 3, enqueue 7, dequeue, enqueue 9, peek, dequeue, dequeue, dequeue',
      },
    ],
  },
  generateInput: (seed) => ({
    ops: formatOps(generateOps(seed, ['enqueue'], ['dequeue', 'peek'])),
  }),
  run(input: OpsInput) {
    const ops = parseOps(input.ops, ALLOWED, ['enqueue']);
    const t = LinkedTracer.fromValues([], { mode: 'queue' });
    const output: (number | 'empty')[] = [];
    t.line(2)
      .say('Start with an empty queue: front and rear are null.')
      .auxiliary('output', 'array', output.slice());
    for (const op of ops) {
      const front = t.at('front');
      const rear = t.at('rear');
      if (op.name === 'enqueue' && op.value !== undefined) {
        t.line(4).say(`enqueue(${op.value}).`).note('enqueue');
        const node = t.createNode(op.value);
        t.line(5).say(`Create a node holding ${op.value}.`).highlightNode([node], 'active');
        if (rear === null) {
          t.line(6).say('The queue is empty, so the new node is the front.').pointer('front', node);
        } else {
          t.line(7)
            .say(`Link the current rear (${t.value(rear)}) to the new node.`)
            .link(rear, node);
        }
        t.line(8).say('Move rear to the new node.').pointer('rear', node);
        t.highlightNode([], 'active');
      } else if (op.name === 'dequeue') {
        t.line(10).say('dequeue().').note('dequeue');
        if (front === null) {
          output.push('empty');
          t.line(11)
            .say('The queue is empty; nothing to dequeue.')
            .auxiliary('output', 'array', output.slice());
          continue;
        }
        const value = Number(t.value(front));
        t.line(12).say(`Read the front value, ${value}.`).highlightNode([front], 'compare');
        const next = t.nextOf(front);
        t.line(13)
          .say(
            next
              ? `Move front to the next node (${t.value(next)}).`
              : 'That was the only node; front becomes null.',
          )
          .pointer('front', next);
        if (next === null)
          t.line(14).say('The queue is now empty, so rear is null too.').pointer('rear', null);
        output.push(value);
        t.line(15).say(`Return ${value}.`).deleteNode(front);
        t.auxiliary('output', 'array', output.slice());
      } else {
        t.line(17).say('peek at the front.').note('peek');
        if (front === null) {
          output.push('empty');
          t.line(18).say('The queue is empty.').auxiliary('output', 'array', output.slice());
          continue;
        }
        output.push(Number(t.value(front)));
        t.line(18)
          .say(`The front value is ${t.value(front)}; the queue is unchanged.`)
          .highlightNode([front], 'found');
        t.auxiliary('output', 'array', output.slice());
        t.highlightNode([], 'found');
      }
    }
    t.line(1)
      .say(`Done. ${t.size()} value${t.size() === 1 ? '' : 's'} remain in the queue.`)
      .note('done');
    return t.finish();
  },
});
