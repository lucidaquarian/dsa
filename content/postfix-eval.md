# Evaluating postfix

## Intuition

Postfix, or reverse Polish notation, writes each operator after the two things it acts on: `3 4 +` rather than `3 + 4`. The form looks strange and buys a lot — the order of operations is already settled by the text, so evaluating needs no precedence table, no brackets, no lookahead.

The method is a stack and a single pass. A number is pushed. An operator pops two values, applies itself, and pushes the result back. When the input is exhausted exactly one value remains, and that is the answer.

What makes it work is that a result is indistinguishable from an operand. Once `3 4 +` has become `7`, nothing downstream can tell whether that 7 was written or computed. Sub-expressions collapse with no bookkeeping about where they began or ended.

The one place to be careful is the order of the two pops. The value that comes off first sat on top, which means it was the operand written *second* — the right-hand one. For `+` and `*` the mistake is invisible, since both are commutative. For `-` it silently negates the answer, which is why `9 4 -` must be 5 and not −5.

Postfix is what compilers tend to emit after parsing, and what stack machines and RPN calculators run directly; the conversion is repaid every time the expression runs.

## Pseudocode

```text
procedure EVALUATE(tokens)
  stack ← empty
  for t in tokens
    if t is a number
      push Number(t)
    else
      right ← pop()                   // popped first, so written second
      left  ← pop()
      push apply(t, left, right)
  return pop()                        // exactly one value should remain
```

## Complexity

O(n) time, each token handled once and never revisited. O(n) space for the stack; its depth is the number of operands appearing before the operator that consumes them, so deep nesting is the expensive case.

## When to use

Evaluating already-converted expressions, running stack-machine bytecode, and any calculator taking RPN input. It pairs with shunting-yard, which produces exactly this form.

## Pitfalls

Popping the operands the wrong way round is the classic error and hides completely behind commutative operators, so tests need a subtraction. Beyond that, validity is worth checking explicitly: an operator arriving with fewer than two values on the stack means the input was malformed, and finishing with more than one value left means the same. Neither shows up as a wrong answer — both show up as a confident answer to a question nobody asked.
