import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import {
  applyOperator,
  expressionSchema,
  generatePostfix,
  isOperator,
  tokenize,
  type ExpressionInput,
} from './expression';

/** The displayed `isNumber`: a token that `Number()` turns into an actual number. */
const isNumber = (token: string): boolean => Number.isFinite(Number(token));

const source = `function evaluate(tokens: string[]): number {
  const stack: number[] = [];
  for (const t of tokens) {
    if (isNumber(t)) {
      stack.push(Number(t));
    } else {
      const right = stack.pop();                  // second operand came off first
      const left = stack.pop();
      stack.push(apply(t, left, right));
    }
  }
  return stack.pop();
}
`;

export const postfixEval = defineAlgorithm({
  id: 'postfix-eval',
  name: 'Evaluating postfix',
  category: 'stack-queue',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['stack', 'evaluation', 'application'],
  source: { ts: source },
  inputSchema: expressionSchema('Postfix expression', '3 4 2 * + 1 5 - -'),
  generateInput: (seed) => generatePostfix(seed),
  run(input: ExpressionInput) {
    const t = LinkedTracer.fromValues([], { mode: 'stack' });
    const tokens = tokenize(input.expression);
    /**
     * Every token is a number or one of `+ - *` before a step is emitted. The loop below sorts
     * tokens by elimination — anything that is not an operator is a value — and that only agrees
     * with the displayed `if (isNumber(t))` when nothing else can arrive. Unchecked, `6 2 /` had
     * the page announce that `/` was a value, push `Number('/')`, and go on to report NaN as the
     * answer; an unsupported operator is a token this page cannot read, not an operand.
     */
    for (const tok of tokens) {
      if (!isOperator(tok) && !isNumber(tok)) {
        throw new Error(`Unknown token "${tok}"; use numbers and the operators +, - or *.`);
      }
    }
    const show = (index: number, extra: Record<string, unknown> = {}): void => {
      t.auxiliary('reading', 'map', {
        input: tokens.map((tok, i) => (i === index ? `[${tok}]` : tok)).join(' '),
        ...extra,
      });
    };

    t.line(2).say(
      'Postfix carries no brackets and needs no precedence rules, because the order is already ' +
        'settled: every operator applies to the two values immediately before it. One stack and ' +
        'one pass are enough, and there is nothing to look ahead to.',
    );
    show(-1);

    let applied = 0;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i] ?? '';
      show(i);
      if (!isOperator(tok)) {
        const node = t.createNode(Number(tok));
        t.line(4).say(`${tok} is a value; push it and read on.`).link(node, t.at('top'));
        t.pointer('top', node);
        show(i);
        continue;
      }

      const rightNode = t.at('top');
      const leftNode = rightNode === null ? null : t.nextOf(rightNode);
      if (rightNode === null || leftNode === null) {
        t.line(7)
          .say(
            `${tok} needs two values and the stack does not have them: this is not valid postfix.`,
          )
          .highlightNode(rightNode === null ? [] : [rightNode], 'error');
        t.auxiliary('result', 'map', { valid: false, at: i });
        return t.finish();
      }

      const right = Number(t.value(rightNode));
      const left = Number(t.value(leftNode));
      /**
       * The order matters and is easy to get backwards: the value popped first is the operand on
       * the *right*. For `-` that is the difference between the answer and its negation.
       */
      t.line(7)
        .say(
          `${tok} takes the two values below it. ${String(right)} came off first, so it is the ` +
            `right-hand operand; ${String(left)} is the left. Popping them the other way round ` +
            `would compute ${String(right)} ${tok} ${String(left)} instead.`,
        )
        .highlightNode([rightNode, leftNode], 'compare');
      show(i);

      const value = applyOperator(tok, left, right);
      applied++;
      const below = t.nextOf(leftNode);
      t.pointer('top', below);
      t.deleteNode(rightNode);
      t.deleteNode(leftNode);
      const node = t.createNode(value);
      t.line(9)
        .say(
          `${String(left)} ${tok} ${String(right)} = ${String(value)}. That result is pushed back and behaves like any other value.`,
        )
        .link(node, below);
      t.pointer('top', node);
      t.highlightNode([node], 'found');
      show(i);
    }

    const top = t.at('top');
    const remaining = t.size();
    if (top === null || remaining !== 1) {
      t.line(12)
        .say(
          `The input ran out with ${String(remaining)} values still on the stack rather than one, ` +
            'so this was not a complete postfix expression.',
        )
        .auxiliary('result', 'map', { valid: false, left: remaining });
      return t.finish();
    }

    const answer = Number(t.value(top));
    t.line(12)
      .say(
        `One value is left, and that is the answer: ${String(answer)}. It took ${String(applied)} ` +
          'applications and no backtracking — every operator was ready the moment it was read.',
      )
      .highlightNode([top], 'found');
    t.auxiliary('result', 'map', { value: answer, operators: applied, valid: true });
    return t.finish();
  },
});
