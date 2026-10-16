import {
  applyOperator,
  expressionSchema,
  generatePostfix,
  isOperator,
  PRECEDENCE,
  tokenize,
  type ExpressionInput,
} from '@/algorithms/stackQueue/expression';
import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';

const source = `function build(postfix: string[]): Node {
  const stack: Node[] = [];
  for (const token of postfix) {
    if (!isOperator(token)) { stack.push(leaf(Number(token))); continue; }
    const right = stack.pop();                  // second operand came off first
    const left = stack.pop();
    stack.push({ op: token, left, right });     // a subtree, pushed like any value
  }
  return stack.pop();
}

function evaluate(node: Node): number {
  if (node.op === undefined) return node.value;
  return apply(node.op, evaluate(node.left), evaluate(node.right));
}
`;

export const expressionTree = defineAlgorithm({
  id: 'expression-tree',
  name: 'Expression tree: build and evaluate',
  category: 'tree',
  structure: 'tree',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['parsing', 'postorder', 'application'],
  source: { ts: source },
  inputSchema: expressionSchema('Postfix expression', '3 4 2 * + 1 5 - -'),
  generateInput: (seed) => generatePostfix(seed),
  run(input: ExpressionInput) {
    const t = TreeTracer.empty();
    const tokens = tokenize(input.expression);
    const stack: string[] = [];

    /** The subtree rooted at `id`, printed in infix with only the brackets it needs. */
    const infixOf = (id: string, parentPrecedence = 0, isRight = false): string => {
      const left = t.left(id);
      const right = t.right(id);
      const label = String(t.value(id));
      if (left === null || right === null || !isOperator(label)) return label;
      const p = PRECEDENCE[label];
      const inner = `${infixOf(left, p)} ${label} ${infixOf(right, p, true)}`;
      return p < parentPrecedence || (p === parentPrecedence && isRight) ? `(${inner})` : inner;
    };

    const show = (index: number): void => {
      t.auxiliary('reading', 'map', {
        input: tokens.map((tok, i) => (i === index ? `[${tok}]` : tok)).join(' '),
        stack: stack.length === 0 ? '—' : stack.map((id) => infixOf(id)).join('   '),
      });
    };

    t.line(2).say(
      'Evaluating postfix with a stack of numbers throws the expression away as it goes.',
    );
    show(-1);
    // Two stages, and the two notes name them: the single pass that builds the tree, then the
    // walk that evaluates it. 'evaluate' is the boundary worth scrubbing to. 'build' is not: it
    // sits two steps in, at a place the axis's left end already stands for, and it is here to
    // clear the two-label minimum in `phaseTicks` so that 'evaluate' is drawn at all. The three
    // malformed-input exits below therefore say their failure on the result panel rather than in
    // a note. A note there would pair with 'build' and leave a bad expression with an axis
    // reading 'build, stack underflow' — an error channel dressed up as a phase channel.
    t.line(2)
      .say(
        'Push subtrees instead of numbers and the same single pass leaves a tree behind — one ' +
          'that can be evaluated again, printed in any order, or rewritten.',
      )
      .phase('build');

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i] ?? '';
      show(i);
      if (!isOperator(token)) {
        const value = Number(token);
        if (!Number.isFinite(value)) {
          t.line(4)
            .say(`${token} is neither a number nor an operator, so this is not valid postfix.`)
            .auxiliary('result', 'map', { valid: false, at: i });
          return t.finish();
        }
        t.line(4).say(`${token} is a value. It becomes a leaf, and a leaf is a complete subtree.`);
        const node = t.createNode(value);
        t.setRoot(node);
        t.highlightNode([node], 'active');
        stack.push(node);
        show(i);
        continue;
      }

      // Peeked rather than popped, so the narration below can describe the stack as it stands.
      const rightId = stack[stack.length - 1];
      const leftId = stack[stack.length - 2];
      if (rightId === undefined || leftId === undefined) {
        t.line(5)
          .say(`${token} needs two subtrees below it and the stack does not have them.`)
          .auxiliary('result', 'map', { valid: false, at: i });
        return t.finish();
      }

      /**
       * The same trap as evaluating postfix directly: the subtree popped first belongs on the
       * right. Hanging them the other way round builds a tree for a different expression.
       */
      t.line(5)
        .say(
          `${token} takes the two subtrees below it. ${infixOf(rightId)} came off first, so it ` +
            `hangs on the right; ${infixOf(leftId)} on the left.`,
        )
        .highlightNode([rightId, leftId], 'compare');
      stack.pop();
      stack.pop();

      const parent = t.createNode(token);
      // Made the root before its children are hung, so the picture never shows a node above
      // the root: the two subtrees stay side by side until the edges actually join them.
      t.setRoot(parent);
      t.setChild(parent, 'left', leftId);
      t.line(7)
        .say(
          `Hang both under a node holding ${token}. The operator does not need brackets to say ` +
            'what it applies to — the two edges say it.',
        )
        .setChild(parent, 'right', rightId);
      t.highlightNode([], 'compare');
      t.highlightNode([parent], 'active');
      stack.push(parent);
      show(i);
    }

    const root = stack.pop();
    if (root === undefined || stack.length > 0) {
      t.line(9)
        .say(
          `The input ran out with ${plural(stack.length + (root === undefined ? 0 : 1), 'subtree')} ` +
            'left rather than one, so this was not a complete postfix expression.',
        )
        .auxiliary('result', 'map', { valid: false });
      return t.finish();
    }

    t.setRoot(root);
    t.highlightNode([], 'active');
    show(-1);
    t.line(9)
      .say(
        'One subtree is left, and it is the whole expression. Nothing in it records the order ' +
          'the tokens arrived in: the shape is the order.',
      )
      .highlightNode([root], 'found');

    let applied = 0;
    const evaluate = (id: string): number => {
      const left = t.left(id);
      const right = t.right(id);
      const label = String(t.value(id));
      if (left === null || right === null || !isOperator(label)) {
        t.line(13).say(`${label} is a leaf, so its value is already known.`).visit(id);
        return Number(label);
      }
      const leftValue = evaluate(left);
      const rightValue = evaluate(right);
      const value = applyOperator(label, leftValue, rightValue);
      applied++;
      t.line(14)
        .say(
          `Both children of this ${label} are known: ${String(leftValue)} ${label} ` +
            `${String(rightValue)} = ${String(value)}. An operator can never be applied earlier ` +
            'than that, which is why the walk is bottom-up.',
        )
        .highlightNode([id], 'compare');
      // The renderer prints each meta entry as `key=value`, so an empty key reads as `=17`.
      t.setNodeMeta(id, '', value);
      t.visit(id);
      return value;
    };

    t.line(12)
      .say(
        'To evaluate, visit both children before the node itself. Nothing else is possible: an ' +
          'operator has no operands until its subtrees are numbers.',
      )
      .highlightNode([], 'found');
    // The note trails the step rather than riding it: `phaseTicks` puts its tick on the note's
    // own step, and a note changes nothing, so a note that led would mark the step before —
    // still showing the build's finished tree lit up.
    t.phase('evaluate');
    const answer = evaluate(root);
    t.highlightNode([], 'compare');

    t.line(14)
      .say(
        `The root is the last node reached, so its value is the answer: ${String(answer)}. ` +
          `${plural(applied, 'operator')} applied, each exactly once.`,
      )
      .highlightNode([root], 'found');
    t.auxiliary('result', 'map', {
      value: answer,
      operators: applied,
      infix: infixOf(root),
      valid: true,
    });
    return t.finish();
  },
});
