import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { formatOps, generateOps, parseOps } from './ops';

const source = `class Stack {
  top: Node | null = null;
  push(value: number): void {
    const node = new Node(value);
    node.next = this.top;
    this.top = node;
  }
  pop(): number | undefined {
    if (this.top === null) return undefined;
    const value = this.top.value;
    this.top = this.top.next;
    return value;
  }
  peek(): number | undefined {
    return this.top?.value;
  }
}
`;

export interface OpsInput {
  ops: string;
}

const ALLOWED = ['push', 'pop', 'peek'] as const;

export const stackOperations = defineAlgorithm({
  id: 'stack-operations',
  name: 'Stack: push, pop, peek',
  category: 'stack-queue',
  structure: 'linked',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(n)' },
  tags: ['stack', 'LIFO', 'linked'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'string',
        key: 'ops',
        label: 'Operations',
        maxLength: 160,
        default: 'push 3, push 7, peek, pop, push 9, pop, pop, pop',
      },
    ],
  },
  generateInput: (seed) => ({ ops: formatOps(generateOps(seed, ['push'], ['pop', 'peek'])) }),
  run(input: OpsInput) {
    const ops = parseOps(input.ops, ALLOWED, ['push']);
    const t = LinkedTracer.fromValues([], { mode: 'stack' });
    const output: (number | 'empty')[] = [];
    t.line(2)
      .say('Start with an empty stack: top is null.')
      .auxiliary('output', 'array', output.slice());
    for (const op of ops) {
      const top = t.at('top');
      if (op.name === 'push' && op.value !== undefined) {
        t.line(3).say(`push(${op.value}).`).note('push');
        const node = t.createNode(op.value);
        t.line(4).say(`Create a node holding ${op.value}.`).highlightNode([node], 'active');
        t.line(5)
          .say(
            top
              ? `Point it at the current top (${t.value(top)}).`
              : 'The stack is empty, so its next is null.',
          )
          .link(node, top);
        t.line(6).say('Move top to the new node.').pointer('top', node);
        t.highlightNode([], 'active');
      } else if (op.name === 'pop') {
        t.line(8).say('pop().').note('pop');
        if (top === null) {
          output.push('empty');
          t.line(9)
            .say('The stack is empty; nothing to pop.')
            .auxiliary('output', 'array', output.slice());
          continue;
        }
        const value = Number(t.value(top));
        t.line(10).say(`Read the top value, ${value}.`).highlightNode([top], 'compare');
        const next = t.nextOf(top);
        t.line(11)
          .say(
            next
              ? `Move top to the next node (${t.value(next)}).`
              : 'That was the last node; top becomes null.',
          )
          .pointer('top', next);
        output.push(value);
        t.line(12).say(`Return ${value}.`).deleteNode(top);
        t.auxiliary('output', 'array', output.slice());
      } else {
        t.line(14).say('peek().').note('peek');
        if (top === null) {
          output.push('empty');
          t.line(15)
            .say('The stack is empty; peek returns undefined.')
            .auxiliary('output', 'array', output.slice());
          continue;
        }
        output.push(Number(t.value(top)));
        t.line(15)
          .say(`The top value is ${t.value(top)}; the stack is unchanged.`)
          .highlightNode([top], 'found');
        t.auxiliary('output', 'array', output.slice());
        t.highlightNode([], 'found');
      }
    }
    t.line(1)
      .say(`Done. ${t.size()} value${t.size() === 1 ? '' : 's'} remain on the stack.`)
      .note('done');
    return t.finish();
  },
});
