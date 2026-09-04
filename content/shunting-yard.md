# Infix to postfix (shunting-yard)

## Intuition

Infix is written for people. `3 + 4 * 2` needs a rule that `*` binds tighter than `+`, and brackets to override it. A machine reading left to right cannot act on `+` when it meets it: what comes later may outrank it.

Postfix has no such problem. `3 4 2 * +` says: take 4 and 2, multiply, add 3. No brackets, no precedence table, no lookahead. Dijkstra's shunting-yard algorithm converts one to the other in one pass.

The idea: operands are always ready, operators never are. Numbers go straight to the output as read; operators wait on a stack until nothing later can need to run first.

Certainty comes from one comparison. When an operator arrives, anything on the stack binding *at least as tightly* runs first, so it is unloaded before the newcomer waits. "At least as tightly" rather than "more tightly" is what makes `9 - 4 - 3` group leftwards into `(9 - 4) - 3`. Strict comparison gives right-associative subtraction: wrong arithmetic, not an odd shape.

Brackets use the same machinery. An opening bracket is a marker nothing may be popped past; a closing one unloads down to it and discards both. Brackets never reach the output: postfix does not need them.

## Pseudocode

```text
procedure TO_POSTFIX(tokens)
  out ← [], ops ← empty stack
  for t in tokens
    if number(t)  : append t to out
    else if t="(" : push t
    else if t=")" : while top≠"(" : append pop() to out
                    pop()               // discard the "("
    else          : while ops≠∅ and top≠"(" and prec(top) ≥ prec(t)
                      append pop() to out   // ≥, not >: left assoc
                    push t
  while ops ≠ ∅ : append pop() to out
```

## Complexity

O(n) time: each token is pushed and popped at most once. O(n) space, since the stack can hold every operator at once — as `1 + ( 2 + ( 3 + ...` does.

## When to use

Calculators, spreadsheet formula engines, and query parsers. It is the standard answer to "parse an expression without a tree", and postfix evaluation's partner.

## Pitfalls

The `≥` above is the bug people write as `>`. Right-associative operators such as exponentiation invert it, needing `>` for that operator alone. Unary minus is awkward, usually detected while tokenising and given its own precedence. Mismatched brackets need a check: a stray `(` is left on the stack, a stray `)` empties it hunting a marker that is not there.
