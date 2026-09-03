import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { formatOps, generateOps, parseOps } from './ops';
import type { OpsInput } from './stack';

const source = `class Deque {
  front: Node | null = null;
  rear: Node | null = null;
  pushFront(value: number): void {
    const node = new Node(value);
    node.next = this.front;
    if (this.front) this.front.prev = node; else this.rear = node;
    this.front = node;
  }
  pushBack(value: number): void {
    const node = new Node(value);
    node.prev = this.rear;
    if (this.rear) this.rear.next = node; else this.front = node;
    this.rear = node;
  }
  popFront(): number | undefined {
    if (!this.front) return undefined;
    const value = this.front.value;
    this.front = this.front.next;
    if (this.front) this.front.prev = null; else this.rear = null;
    return value;
  }
  popBack(): number | undefined {
    if (!this.rear) return undefined;
    const value = this.rear.value;
    this.rear = this.rear.prev;
    if (this.rear) this.rear.next = null; else this.front = null;
    return value;
  }
}
`;

const ALLOWED = ['push-front', 'push-back', 'pop-front', 'pop-back'] as const;

export const dequeOperations = defineAlgorithm({
  id: 'deque-operations',
  name: 'Deque: push and pop at both ends',
  category: 'stack-queue',
  structure: 'linked',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(n)' },
  tags: ['deque', 'doubly-linked'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'string',
        key: 'ops',
        label: 'Operations',
        maxLength: 200,
        default: 'push-back 3, push-front 7, push-back 9, pop-front, pop-back, pop-back, pop-front',
      },
    ],
  },
  generateInput: (seed) => ({
    ops: formatOps(generateOps(seed, ['push-front', 'push-back'], ['pop-front', 'pop-back'])),
  }),
  run(input: OpsInput) {
    const ops = parseOps(input.ops, ALLOWED, ['push-front', 'push-back']);
    const t = LinkedTracer.fromValues([], { mode: 'queue', doubly: true });
    const output: (number | 'empty')[] = [];
    t.line(2)
      .say('Start with an empty deque: front and rear are null.')
      .auxiliary('output', 'array', output.slice());
    for (const op of ops) {
      const front = t.at('front');
      const rear = t.at('rear');
      switch (op.name) {
        case 'push-front': {
          const value = op.value ?? 0;
          t.line(4).say(`pushFront(${value}).`).note('pushFront');
          const node = t.createNode(value);
          t.line(5).say(`Create a node holding ${value}.`).highlightNode([node], 'active');
          t.line(6)
            .say(front ? `Point it at the current front (${t.value(front)}).` : 'Its next is null.')
            .link(node, front);
          t.line(8).say('Move front to the new node.').pointer('front', node);
          if (!front)
            t.line(7).say('The deque was empty, so it is also the rear.').pointer('rear', node);
          t.highlightNode([], 'active');
          break;
        }
        case 'push-back': {
          const value = op.value ?? 0;
          t.line(10).say(`pushBack(${value}).`).note('pushBack');
          const node = t.createNode(value);
          t.line(11).say(`Create a node holding ${value}.`).highlightNode([node], 'active');
          if (rear)
            t.line(13)
              .say(`Link the current rear (${t.value(rear)}) to it.`)
              .link(rear, node);
          else
            t.line(13).say('The deque was empty, so it is also the front.').pointer('front', node);
          t.line(14).say('Move rear to the new node.').pointer('rear', node);
          t.highlightNode([], 'active');
          break;
        }
        case 'pop-front': {
          t.line(16).say('popFront().').note('popFront');
          if (!front) {
            output.push('empty');
            t.line(17).say('The deque is empty.').auxiliary('output', 'array', output.slice());
            break;
          }
          const value = Number(t.value(front));
          t.line(18).say(`Read the front value, ${value}.`).highlightNode([front], 'compare');
          const next = t.nextOf(front);
          t.line(19)
            .say(
              next
                ? `Move front to ${t.value(next)}.`
                : 'That was the only node; front becomes null.',
            )
            .pointer('front', next);
          if (!next)
            t.line(20).say('The deque is empty, so rear is null too.').pointer('rear', null);
          output.push(value);
          t.line(21).say(`Return ${value}.`).deleteNode(front);
          t.auxiliary('output', 'array', output.slice());
          break;
        }
        case 'pop-back': {
          t.line(23).say('popBack().').note('popBack');
          if (!rear) {
            output.push('empty');
            t.line(24).say('The deque is empty.').auxiliary('output', 'array', output.slice());
            break;
          }
          const value = Number(t.value(rear));
          t.line(25).say(`Read the rear value, ${value}.`).highlightNode([rear], 'compare');
          const chain = t.chain();
          const prev = chain[chain.length - 2] ?? null;
          t.line(26)
            .say(
              prev
                ? `Move rear back to ${t.value(prev)} via its prev link.`
                : 'That was the only node; rear becomes null.',
            )
            .pointer('rear', prev);
          if (prev) t.line(27).say('Clear the old rear link.').link(prev, null);
          else t.line(27).say('The deque is empty, so front is null too.').pointer('front', null);
          output.push(value);
          t.line(28).say(`Return ${value}.`).deleteNode(rear);
          t.auxiliary('output', 'array', output.slice());
          break;
        }
        default:
          break;
      }
    }
    t.line(1)
      .say(`Done. ${t.size()} value${t.size() === 1 ? '' : 's'} remain.`)
      .note('done');
    return t.finish();
  },
});
