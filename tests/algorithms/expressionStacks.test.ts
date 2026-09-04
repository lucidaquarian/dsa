import { describe, expect, it } from 'vitest';
import { generateInfix, generatePostfix, tokenize } from '@/algorithms/stackQueue/expression';
import { postfixEval } from '@/algorithms/stackQueue/postfixEval';
import { shuntingYard } from '@/algorithms/stackQueue/shuntingYard';
import type { LinkedSnapshot, Trace } from '@/engine/trace';

const last = (trace: Trace<'linked'>): LinkedSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'linked'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

/**
 * A recursive-descent parser, which shares no code with the shunting-yard page. Checking the
 * page against a stack-based reference would only prove the two agreed on the same mistake.
 */
function evaluateInfix(expression: string): number {
  const tokens = tokenize(expression);
  let at = 0;
  const peek = (): string => tokens[at] ?? '';
  const term = (): number => {
    if (peek() === '(') {
      at++;
      const value = sum();
      at++; // the ')'
      return value;
    }
    return Number(tokens[at++]);
  };
  const product = (): number => {
    let value = term();
    while (peek() === '*') {
      at++;
      value *= term();
    }
    return value;
  };
  const sum = (): number => {
    let value = product();
    while (peek() === '+' || peek() === '-') {
      const op = tokens[at++];
      const right = product();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  };
  return sum();
}

/** Straightforward postfix evaluation, independent of the traced page. */
function evaluatePostfix(expression: string): number {
  const stack: number[] = [];
  for (const token of tokenize(expression)) {
    if (token === '+' || token === '-' || token === '*') {
      const right = stack.pop() ?? 0;
      const left = stack.pop() ?? 0;
      stack.push(token === '+' ? left + right : token === '-' ? left - right : left * right);
    } else stack.push(Number(token));
  }
  return stack.pop() ?? 0;
}

const producedPostfix = (expression: string): string => {
  const postfix: unknown = panel(shuntingYard.run({ expression }), 'reading').postfix;
  return typeof postfix === 'string' ? postfix : '';
};

describe('Infix to postfix (shunting-yard)', () => {
  it('produces a postfix form that means the same thing, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const { expression } = generateInfix(seed);
      expect(evaluatePostfix(producedPostfix(expression)), `seed ${seed}: ${expression}`).toBe(
        evaluateInfix(expression),
      );
    }
  });

  it('keeps the operands in their original order and drops every bracket', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const { expression } = generateInfix(seed);
      const digits = (s: string): string[] => tokenize(s).filter((t) => /^\d+$/.test(t));
      const postfix = producedPostfix(expression);
      expect(digits(postfix), `seed ${seed}`).toEqual(digits(expression));
      expect(postfix, `seed ${seed}`).not.toContain('(');
      expect(postfix, `seed ${seed}`).not.toContain(')');
    }
  });

  /** The two cases the whole algorithm exists for, pinned by hand. */
  it('gets precedence and left-associativity right', () => {
    expect(producedPostfix('3 + 4 * 2')).toBe('3 4 2 * +');
    expect(producedPostfix('3 * 4 + 2')).toBe('3 4 * 2 +');
    expect(producedPostfix('( 3 + 4 ) * 2')).toBe('3 4 + 2 *');
    // a - b - c is (a - b) - c, which is what popping on equal precedence buys.
    expect(producedPostfix('9 - 4 - 3')).toBe('9 4 - 3 -');
    expect(producedPostfix('9 - ( 4 - 3 )')).toBe('9 4 3 - -');
  });

  it('leaves nothing on the stack when it finishes', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const trace = shuntingYard.run(generateInfix(seed));
      expect(last(trace).pointers.top, `seed ${seed}`).toBeUndefined();
    }
  });
});

describe('Evaluating postfix', () => {
  it('agrees with an independent evaluation, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const { expression } = generatePostfix(seed);
      expect(panel(postfixEval.run({ expression }), 'result').value, `seed ${seed}`).toBe(
        evaluatePostfix(expression),
      );
    }
  });

  /**
   * The operand order is the classic bug: the value popped first belongs on the right. For a
   * commutative operator it makes no difference, so subtraction is the case that shows it.
   */
  it('puts the first value popped on the right of the operator', () => {
    expect(panel(postfixEval.run({ expression: '9 4 -' }), 'result').value).toBe(5);
    expect(panel(postfixEval.run({ expression: '4 9 -' }), 'result').value).toBe(-5);
    expect(panel(postfixEval.run({ expression: '9 4 - 3 -' }), 'result').value).toBe(2);
  });

  it('counts one application per operator and ends with a single value', () => {
    const trace = postfixEval.run({ expression: '3 4 2 * + 1 5 - -' });
    const state = panel(trace, 'result');
    expect(state.operators).toBe(4);
    expect(state.valid).toBe(true);
    expect(state.value).toBe(15);
  });

  it('refuses an expression that is not valid postfix', () => {
    expect(panel(postfixEval.run({ expression: '3 +' }), 'result').valid).toBe(false);
    expect(panel(postfixEval.run({ expression: '3 4 5 +' }), 'result').valid).toBe(false);
  });
});

describe('the two pages together', () => {
  /** Converting then evaluating must give what the infix expression meant all along. */
  it('round-trips: convert with one page, evaluate with the other', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const { expression } = generateInfix(seed);
      const postfix = producedPostfix(expression);
      expect(panel(postfixEval.run({ expression: postfix }), 'result').value, `seed ${seed}`).toBe(
        evaluateInfix(expression),
      );
    }
  });

  it('both are deterministic', () => {
    const infix = generateInfix(4);
    expect(shuntingYard.run(infix)).toEqual(shuntingYard.run(infix));
    const postfix = generatePostfix(4);
    expect(postfixEval.run(postfix)).toEqual(postfixEval.run(postfix));
  });
});
