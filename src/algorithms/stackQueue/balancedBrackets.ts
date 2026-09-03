import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';

const source = `function isBalanced(s: string): boolean {
  const stack: string[] = [];
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  for (const ch of s) {
    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(ch);
    } else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack.length === 0 || stack.pop() !== pairs[ch]) return false;
    }
  }
  return stack.length === 0;
}
`;

export interface BracketsInput {
  expression: string;
}

const OPEN = '([{';
const CLOSE = ')]}';
const PAIRS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

export function generateBrackets(seed: number, length = 10): string {
  const rng = createRng(seed);
  const balanced = rng.next() < 0.7;
  const out: string[] = [];
  const open: string[] = [];
  while (out.length < length) {
    const canClose = open.length > 0;
    const mustClose = length - out.length <= open.length;
    if (canClose && (mustClose || rng.next() < 0.45)) {
      const o = open.pop() ?? '(';
      out.push(CLOSE[OPEN.indexOf(o)] ?? ')');
    } else {
      const o = OPEN[rng.int(0, 2)] ?? '(';
      open.push(o);
      out.push(o);
    }
  }
  if (!balanced) {
    const i = rng.int(0, length - 1);
    const all = OPEN + CLOSE;
    out[i] = all[rng.int(0, all.length - 1)] ?? ')';
  }
  return out.join('');
}

export const balancedBrackets = defineAlgorithm({
  id: 'balanced-brackets',
  name: 'Balanced brackets',
  category: 'stack-queue',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['stack', 'parsing', 'application'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'string',
        key: 'expression',
        label: 'Expression',
        maxLength: 24,
        default: '{[()()]}',
      },
    ],
  },
  generateInput: (seed) => ({ expression: generateBrackets(seed) }),
  run(input: BracketsInput) {
    const t = LinkedTracer.fromValues([], { mode: 'stack' });
    const s = input.expression;
    const view = (index: number) => ({ text: s, index });
    t.line(2)
      .say(`Scan "${s}" left to right with an empty stack.`)
      .auxiliary('expression', 'map', view(-1));
    const chars = Array.from(s);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i] ?? '';
      t.line(4).say(`Character ${i}: "${ch}".`).auxiliary('expression', 'map', view(i));
      const top = t.at('top');
      if (OPEN.includes(ch)) {
        t.line(5).say(`"${ch}" is an opening bracket.`).note('open');
        const node = t.createNode(ch);
        t.line(6).say(`Push "${ch}" onto the stack.`).link(node, top);
        t.pointer('top', node);
      } else if (CLOSE.includes(ch)) {
        t.line(7).say(`"${ch}" is a closing bracket.`).note('close');
        if (top === null) {
          t.line(8)
            .say(`Nothing is open, so "${ch}" has no match. Not balanced.`)
            .auxiliary('result', 'map', { balanced: false, index: i });
          return t.finish();
        }
        const opened = String(t.value(top));
        t.line(8)
          .say(`Pop "${opened}" and check it matches "${ch}".`)
          .highlightNode([top], 'compare');
        if (opened !== PAIRS[ch]) {
          t.line(8)
            .say(`"${opened}" does not match "${ch}". Not balanced.`)
            .highlightNode([top], 'error');
          t.auxiliary('result', 'map', { balanced: false, index: i });
          return t.finish();
        }
        const next = t.nextOf(top);
        t.pointer('top', next);
        t.line(8).say(`They match. Continue.`).deleteNode(top);
      } else {
        t.line(4).say(`"${ch}" is not a bracket; skip it.`).note('skip');
      }
    }
    t.auxiliary('expression', 'map', view(chars.length));
    const remaining = t.size();
    if (remaining === 0) {
      t.line(11)
        .say('Reached the end with an empty stack. Balanced.')
        .auxiliary('result', 'map', { balanced: true, index: -1 });
    } else {
      t.line(11)
        .say(
          `Reached the end with ${remaining} unclosed bracket${remaining === 1 ? '' : 's'}. Not balanced.`,
        )
        .highlightNode(t.chain(), 'error');
      t.auxiliary('result', 'map', { balanced: false, index: -1 });
    }
    return t.finish();
  },
});
