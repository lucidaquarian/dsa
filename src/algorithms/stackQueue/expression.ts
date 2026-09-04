import { createRng } from '@/engine/random';

export interface ExpressionInput {
  expression: string;
}

export type Operator = '+' | '-' | '*';

/** Higher binds tighter. Only left-associative operators appear here; see the explainer for `^`. */
export const PRECEDENCE: Readonly<Record<Operator, number>> = { '+': 1, '-': 1, '*': 2 };

export const isOperator = (token: string): token is Operator =>
  token === '+' || token === '-' || token === '*';

export const tokenize = (expression: string): string[] =>
  expression.split(/\s+/).filter((t) => t.length > 0);

export function applyOperator(op: Operator, left: number, right: number): number {
  if (op === '+') return left + right;
  if (op === '-') return left - right;
  return left * right;
}

type Node = { kind: 'leaf'; value: number } | { kind: 'op'; op: Operator; a: Node; b: Node };

const countOperators = (node: Node): number =>
  node.kind === 'leaf' ? 0 : 1 + countOperators(node.a) + countOperators(node.b);

/** True when some operator sits above one that binds tighter, which is what the pages are for. */
function hasPrecedenceConflict(node: Node, above = 0): boolean {
  if (node.kind === 'leaf') return false;
  const p = PRECEDENCE[node.op];
  return (
    (above !== 0 && above !== p) ||
    hasPrecedenceConflict(node.a, p) ||
    hasPrecedenceConflict(node.b, p)
  );
}

/**
 * A random expression tree, which both pages are generated from. Building the tree first and
 * printing it two ways means the infix and postfix forms are the same expression by
 * construction, rather than by one page trusting the other's conversion.
 *
 * Candidates are rejected until one is worth showing. Left to itself the recursion often stops
 * at the first level and yields something like `1 + 5`, which demonstrates nothing about
 * precedence — the whole point of both pages.
 */
function buildTree(seed: number, depth = 3): Node {
  const rng = createRng(seed);
  const ops: Operator[] = ['+', '-', '*'];
  const build = (level: number): Node => {
    if (level === 0 || rng.next() < 0.25) return { kind: 'leaf', value: rng.int(1, 9) };
    const op = ops[rng.int(0, ops.length - 1)] ?? '+';
    return { kind: 'op', op, a: build(level - 1), b: build(level - 1) };
  };
  let best: Node = build(depth);
  for (let attempt = 0; attempt < 24; attempt++) {
    if (countOperators(best) >= 3 && hasPrecedenceConflict(best)) return best;
    best = build(depth);
  }
  // Nothing random qualified, so fall back to a shape that always does.
  return {
    kind: 'op',
    op: '+',
    a: { kind: 'leaf', value: rng.int(1, 9) },
    b: {
      kind: 'op',
      op: '*',
      a: { kind: 'leaf', value: rng.int(1, 9) },
      b: { kind: 'op', op: '-', a: { kind: 'leaf', value: 9 }, b: { kind: 'leaf', value: 4 } },
    },
  };
}

/** Parenthesised only where precedence would otherwise change the meaning. */
function toInfix(node: Node, parentPrecedence = 0, isRight = false): string {
  if (node.kind === 'leaf') return String(node.value);
  const p = PRECEDENCE[node.op];
  const inner = `${toInfix(node.a, p)} ${node.op} ${toInfix(node.b, p, true)}`;
  return p < parentPrecedence || (p === parentPrecedence && isRight) ? `( ${inner} )` : inner;
}

const toPostfix = (node: Node): string =>
  node.kind === 'leaf'
    ? String(node.value)
    : `${toPostfix(node.a)} ${toPostfix(node.b)} ${node.op}`;

export const generateInfix = (seed: number): ExpressionInput => ({
  expression: toInfix(buildTree(seed)),
});

export const generatePostfix = (seed: number): ExpressionInput => ({
  expression: toPostfix(buildTree(seed)),
});

export const expressionSchema = (label: string, fallback: string) => ({
  fields: [{ kind: 'string' as const, key: 'expression', label, maxLength: 60, default: fallback }],
});
