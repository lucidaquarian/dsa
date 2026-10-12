import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import {
  expressionSchema,
  generateInfix,
  isOperator,
  PRECEDENCE,
  tokenize,
  type ExpressionInput,
} from './expression';

const source = `function toPostfix(tokens: string[]): string[] {
  const out: string[] = [], ops: string[] = [];
  for (const t of tokens) {
    if (isNumber(t)) out.push(t);
    else if (t === '(') ops.push(t);
    else if (t === ')') {
      while (ops[ops.length - 1] !== '(') out.push(ops.pop());
      ops.pop();                                  // discard the '('
    } else {
      while (ops.length && ops[ops.length - 1] !== '('
             && prec(ops[ops.length - 1]) >= prec(t)) out.push(ops.pop());
      ops.push(t);
    }
  }
  while (ops.length) out.push(ops.pop());
  return out;
}
`;

export const shuntingYard = defineAlgorithm({
  id: 'shunting-yard',
  name: 'Infix to postfix (shunting-yard)',
  category: 'stack-queue',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['stack', 'parsing', 'precedence'],
  source: { ts: source },
  inputSchema: expressionSchema('Infix expression', '3 + 4 * 2 - ( 1 - 5 )'),
  generateInput: (seed) => generateInfix(seed),
  run(input: ExpressionInput) {
    const t = LinkedTracer.fromValues([], { mode: 'stack' });
    const tokens = tokenize(input.expression);
    const out: string[] = [];
    const show = (index: number): void => {
      t.auxiliary('reading', 'map', {
        input: tokens.map((tok, i) => (i === index ? `[${tok}]` : tok)).join(' '),
      });
      t.auxiliary('output', 'array', out.slice());
    };

    t.line(2).say(
      'Postfix needs no brackets and no precedence rules: the operators are already in the ' +
        'order they run. Getting there takes one pass, with a stack holding the operators ' +
        'whose turn has not yet come while operands go straight to the output.',
    );
    show(-1);

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i] ?? '';
      show(i);
      if (!isOperator(tok) && tok !== '(' && tok !== ')') {
        out.push(tok);
        t.line(4).say(`${tok} is a number, so it goes straight to the output.`).note('operand');
        show(i);
        continue;
      }
      if (tok === '(') {
        const node = t.createNode(tok);
        t.line(5)
          .say('An opening bracket waits on the stack as a marker for where to stop later.')
          .link(node, t.at('top'));
        t.pointer('top', node);
        show(i);
        continue;
      }
      if (tok === ')') {
        t.line(7)
          .say('A closing bracket: unload the stack down to the matching opener.')
          // Emitted, not merely armed: each operator coming off arms its own step, and an empty
          // pair of brackets unloads nothing at all, so this sentence never survived to be read.
          .note('unload to the opener');
        let top = t.at('top');
        while (top !== null && String(t.value(top)) !== '(') {
          const popped = String(t.value(top));
          out.push(popped);
          const below = t.nextOf(top);
          t.line(7)
            .say(
              `${popped} comes off and joins the output; everything inside the brackets is done.`,
            )
            .highlightNode([top], 'swap');
          t.pointer('top', below);
          t.deleteNode(top);
          show(i);
          top = below;
        }
        if (top !== null) {
          const below = t.nextOf(top);
          t.line(8).say('Discard the opening bracket. Brackets never reach the output at all.');
          t.pointer('top', below);
          t.deleteNode(top);
          show(i);
        }
        continue;
      }

      /**
       * The precedence test is where the ordering actually happens. Anything on the stack that
       * binds at least as tightly must run first, so it is unloaded before this operator waits.
       * "At least as tightly" rather than "more tightly" is what makes a - b - c group leftwards.
       */
      let top = t.at('top');
      while (top !== null && String(t.value(top)) !== '(') {
        const stacked = String(t.value(top));
        if (!isOperator(stacked) || PRECEDENCE[stacked] < PRECEDENCE[tok]) break;
        out.push(stacked);
        const below = t.nextOf(top);
        t.line(11)
          .say(
            `${stacked} is already waiting and binds at least as tightly as ${tok}, so it runs ` +
              `first and goes to the output now.`,
          )
          .highlightNode([top], 'swap');
        t.pointer('top', below);
        t.deleteNode(top);
        show(i);
        top = below;
      }
      const node = t.createNode(tok);
      t.line(12)
        .say(
          `${tok} waits on the stack until an operator that binds no tighter reaches it — the ` +
            `same precedence counts — or until its own bracket group closes, or the input ends. ` +
            `An opening bracket pushed on top shields it: nothing is popped past one.`,
        )
        .link(node, t.at('top'));
      t.pointer('top', node);
      show(i);
    }

    show(tokens.length);
    let top = t.at('top');
    while (top !== null) {
      const popped = String(t.value(top));
      out.push(popped);
      const below = t.nextOf(top);
      t.line(15)
        .say(`The input is finished, so ${popped} comes off in turn.`)
        .highlightNode([top], 'swap');
      t.pointer('top', below);
      t.deleteNode(top);
      show(tokens.length);
      top = below;
    }

    t.line(16).say(
      `Postfix: ${out.join(' ')}. Every bracket has gone, and no precedence rule is needed to ` +
        'read it — each operator simply takes the two values before it.',
    );
    t.auxiliary('reading', 'map', { input: tokens.join(' '), postfix: out.join(' ') });
    return t.finish();
  },
});
