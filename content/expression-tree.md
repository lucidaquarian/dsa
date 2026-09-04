# Expression tree: build and evaluate

## Intuition

An expression written as text has to encode its own order of evaluation. Infix does it with precedence rules and brackets; postfix does it with position. A tree does it with shape: an operator node's two children *are* its operands, and there is nothing left to interpret.

Building one from postfix is the stack evaluation with a single substitution. Where evaluating pushes numbers, building pushes subtrees. A number becomes a leaf, which is already a complete subtree. An operator pops two subtrees, hangs them under a new node, and pushes that node back. One pass, one stack, and when the input runs out exactly one subtree remains.

The payoff is that the tree outlives the pass. Evaluating postfix directly consumes the expression: the answer arrives and the structure is gone. The tree can be evaluated again with different values bound to its leaves, printed back as infix or prefix by walking it in a different order, or rewritten — constant folding, factoring, differentiation — because the parts it is made of are still addressable.

Evaluation is then a postorder walk, and it could not be anything else. An operator has no operands until both its subtrees are numbers, so children are finished before parents, and the root is finished last.

## Pseudocode

```text
procedure BUILD(tokens)
  stack ← empty
  for t in tokens
    if t is a number
      push Leaf(t)
    else
      right ← pop()                   // popped first, so written second
      left  ← pop()
      push Node(t, left, right)
  return pop()

procedure EVALUATE(node)
  if node is a leaf
    return node.value
  return apply(node.op, EVALUATE(node.left), EVALUATE(node.right))
```

## Complexity

O(n) time to build, one token each. O(n) time to evaluate, one node each. O(n) space for the tree itself, and O(h) for the recursion, where h is the tree's height — the depth of the deepest nesting, which for a badly shaped expression is n.

## When to use

Whenever an expression is worth keeping rather than answering once: compilers and interpreters, symbolic algebra, query planners, and spreadsheet recalculation.

## Pitfalls

The two pops go on in the order they came off: the first is the right child. Swapping them is invisible under `+` and `*` and silently negates every subtraction. The other trap is assuming the tree records how the input was written — it does not. Reading it back as infix regenerates brackets from precedence, so the printed form may not match the source even though the value does.
