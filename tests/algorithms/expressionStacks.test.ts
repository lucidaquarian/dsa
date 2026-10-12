import { describe, expect, it } from 'vitest';
import {
  generateInfix,
  generatePostfix,
  isOperator,
  PRECEDENCE,
  tokenize,
} from '@/algorithms/stackQueue/expression';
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

const prec = (token: string): number | null => (isOperator(token) ? PRECEDENCE[token] : null);

/** The token the `reading` panel shows in brackets, with how much input is left after it. */
const readToken = (snapshot: LinkedSnapshot): { token: string; unread: number } | null => {
  const state = snapshot.auxiliary.reading?.state;
  const input: unknown =
    typeof state === 'object' && state !== null ? Reflect.get(state, 'input') : null;
  if (typeof input !== 'string') return null;
  const shown = tokenize(input);
  const at = shown.findIndex((token) => token.startsWith('[') && token.endsWith(']'));
  return at < 0 ? null : { token: shown[at]?.slice(1, -1) ?? '', unread: shown.length - 1 - at };
};

/** The operator stack, top first, as one snapshot has it. */
const stackOf = (snapshot: LinkedSnapshot): string[] => {
  const values: string[] = [];
  let id = snapshot.pointers.top ?? null;
  while (id !== null) {
    values.push(String(snapshot.nodes[id]?.value ?? ''));
    id = snapshot.next[id] ?? null;
  }
  return values;
};

/** An operator coming off the stack: what left, what was being read, and what the page said. */
interface StackExit {
  operator: string;
  /** The token being read as it left, or null once the input has run out. */
  token: string | null;
  /** Tokens still unread at that point. */
  unread: number;
  message: string;
}

/**
 * Read out of the events rather than the narration: an operator leaves at a `deleteNode`, its
 * value comes from the snapshot before that event, and the sentence is whichever step announced
 * itself last. The opener a closing bracket discards is not an operator, so it is not an exit.
 */
function exitsOf(expression: string): StackExit[] {
  const trace = shuntingYard.run({ expression });
  const before = [trace.initial, ...trace.snapshots];
  const exits: StackExit[] = [];
  let message = '';
  trace.events.forEach((event, i) => {
    if (typeof event.message === 'string') message = event.message;
    const snapshot = before[i];
    if (event.type !== 'deleteNode' || snapshot === undefined) return;
    const operator = String(snapshot.nodes[event.id]?.value ?? '');
    if (!isOperator(operator)) return;
    const read = readToken(snapshot);
    exits.push({ operator, token: read?.token ?? null, unread: read?.unread ?? 0, message });
  });
  return exits;
}

/** An operator going onto the stack: what was pushed, what it landed on, what the page said. */
interface StackPush {
  operator: string;
  /** The stack it landed on, top first. */
  below: string[];
  message: string;
}

/** The same reading of the events for the push step, which is where the waiting is explained. */
function pushesOf(expression: string): StackPush[] {
  const trace = shuntingYard.run({ expression });
  const before = [trace.initial, ...trace.snapshots];
  const pushes: StackPush[] = [];
  trace.events.forEach((event, i) => {
    const snapshot = before[i];
    if (event.type !== 'link' || snapshot === undefined) return;
    const operator = String(snapshot.nodes[event.from]?.value ?? '');
    if (!isOperator(operator)) return;
    pushes.push({ operator, below: stackOf(snapshot), message: event.message ?? '' });
  });
  return pushes;
}

/** Postfix refuses some input outright; both a refusal and a trace are answers a test can read. */
const traceOrNull = (expression: string): Trace<'linked'> | null => {
  try {
    return postfixEval.run({ expression });
  } catch {
    return null;
  }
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

  /**
   * The push step used to promise that an operator "waits on the stack until something of lower
   * precedence turns up, or the end". Two of the three ways an operator actually leaves are
   * neither of those, and both are reached here: an equal-precedence operator arriving, and the
   * operator's own bracket group closing while there is still input to read. Both are read out
   * of the trace, so a reworded page cannot satisfy this.
   */
  it('unloads an operator on equal precedence and when its bracket group closes', () => {
    const onEqual = exitsOf('3 - 4 - 5').filter(
      (exit) => exit.token !== null && prec(exit.token) === prec(exit.operator),
    );
    expect(onEqual, 'an operator left as an equal-precedence operator arrived').not.toEqual([]);
    expect(
      onEqual.every((exit) => exit.unread > 0),
      'the input had not ended',
    ).toBe(true);
    expect(onEqual[0]?.message).toMatch(/at least as tightly/);
    // Which is the whole of left-associativity: the postfix has to mean what the infix meant.
    expect(evaluatePostfix(producedPostfix('3 - 4 - 5'))).toBe(evaluateInfix('3 - 4 - 5'));

    const closing = tokenize('( 1 + 2 ) * 3');
    const onClose = exitsOf('( 1 + 2 ) * 3').filter((exit) => exit.token === ')');
    expect(onClose, 'an operator left when its bracket group closed').not.toEqual([]);
    for (const exit of onClose) {
      expect(exit.unread, 'the input had not ended').toBeGreaterThan(0);
      // And no lower-precedence arrival explains it either: everything still to come binds
      // tighter than what just came off.
      const toCome = closing.slice(-exit.unread).filter(isOperator);
      expect(toCome, 'operators still to arrive').not.toEqual([]);
      expect(toCome.every((token) => PRECEDENCE[token] > (prec(exit.operator) ?? 0))).toBe(true);
    }
  });

  /**
   * Both of those exits are gated on the bracket wall, so it is a fact in its own right: with an
   * opener on top, the `+` underneath sits through an equal-precedence `+` and through the `)`
   * that closes the group, and leaves only when the input ends.
   */
  it('pops nothing past an opening bracket', () => {
    expect(
      pushesOf('1 + ( 2 + 3 )').map((push) => push.below),
      'the inner + lands on the opener, with an equal-precedence + shielded below it',
    ).toEqual([[], ['(', '+']]);
    const exits = exitsOf('1 + ( 2 + 3 )');
    expect(exits.length, 'both operators come off, one at a time').toBe(2);
    expect(exits[0]?.token, 'the inner + comes off when its group closes').toBe(')');
    expect(exits[1]?.token, 'the outer + waits for the end of the input').toBeNull();
  });

  /**
   * The push step is prose — nothing computes a sentence — so it is held against the two rows
   * above, which establish the exits as facts. "lower precedence" is the specific falsehood: an
   * operator of equal precedence unloads it too, and a closing bracket or the end of the input
   * unloads it with no operator arriving at all.
   */
  it('names, on the push step, the ways an operator really leaves', () => {
    const said = pushesOf('1 + ( 2 + 3 )').map((push) => push.message);
    expect(said, 'the push step narrates').not.toEqual([]);
    for (const message of said) {
      expect(message).toMatch(/binds no tighter/);
      expect(message).toMatch(/same precedence|equal precedence/);
      expect(message).toMatch(/bracket/);
      expect(message).not.toMatch(/lower precedence/);
    }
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

  /**
   * The expression box is free text, and `isOperator` knows only `+ - *`, so sorting tokens by
   * elimination — anything that is not an operator is a value — is not the `if (isNumber(t))` the
   * page displays. On `6 2 /` the page announced that `/` was a value, pushed `Number('/')`, and
   * on `3 x +` went on to report NaN as the answer. Whatever the page does with a token it cannot
   * read, it must not compute with it: neither a refusal nor an in-trace step can leave NaN on
   * the stack or call the run valid.
   */
  it('never computes with a token it cannot read', () => {
    for (const expression of ['6 2 /', '2 3 ^', '3 x +']) {
      const trace = traceOrNull(expression);
      if (trace === null) continue; // refusing the token outright is an answer
      const stacked = [trace.initial, ...trace.snapshots].flatMap((snapshot) =>
        Object.values(snapshot.nodes).map((node) => Number(node.value)),
      );
      expect(
        stacked.filter((value) => !Number.isFinite(value)),
        expression,
      ).toEqual([]);
      expect(panel(trace, 'result').valid, expression).not.toBe(true);
    }
  });

  /**
   * The other half of that. An expression of readable tokens that is not valid postfix is a
   * lesson the explainer teaches, not a parse error, so it has to play out in the trace — the
   * row above reads `valid` off it, which only works if the run was traced at all.
   */
  it('traces a malformed expression instead of rejecting the input', () => {
    for (const expression of ['3 +', '3 4 5 +', '3 4 - -']) {
      const trace = traceOrNull(expression);
      expect(trace, expression).not.toBeNull();
      if (trace === null) continue;
      expect(panel(trace, 'result').valid, expression).toBe(false);
    }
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
