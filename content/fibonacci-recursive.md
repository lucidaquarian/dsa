# Fibonacci: naive recursion

## Intuition

The Fibonacci numbers are defined by `F(n) = F(n-1) + F(n-2)` with `F(0) = 0` and `F(1) = 1`. The most literal program follows the definition exactly: call the function for `n-1` and `n-2` and add the results.

The recursion tree this produces is enormous. `fib(5)` calls `fib(4)` and `fib(3)`; `fib(4)` calls `fib(3)` again. Nothing remembers earlier answers, so the same subproblem is solved many times. That repetition, overlapping subproblems, is what every dynamic programming method exists to remove.

On the canvas, watch the tree branch out and count how often the same small arguments reappear near the leaves. The depth is only `n`, but the width almost doubles at every level.

## Pseudocode

```text
procedure FIB(n)
  if n <= 1 then
    return n
  return FIB(n - 1) + FIB(n - 2)
```

## Complexity

- Every call with `n > 1` spawns two more, so the call count grows like the Fibonacci sequence itself, roughly `φⁿ` with `φ ≈ 1.618`, giving `O(φⁿ)` on average.
- The looser `O(2ⁿ)` treats the tree as a full binary tree of depth `n`; no input makes the method cheaper, so best and worst are both `O(2ⁿ)`.
- Space is `O(n)`: only one root-to-leaf path sits on the call stack at a time.

## When to use

- Only as a teaching example, or for tiny `n` where clarity beats speed.
- Reach for memoisation to keep the recursive shape while removing repeated work.
- Reach for tabulation or the two-variable loop when iteration is fine and stack depth matters.
- Use fast doubling or matrix exponentiation for very large `n`.

## Pitfalls

- Around `n = 40` the call takes seconds; above `n = 78` the result leaves JavaScript's safe integer range.
- Omitting the `n <= 1` base case recurses forever.
- The animation shows that most work is redundant: note how many times `fib(2)` is evaluated.
- Deep recursion can overflow the stack before arithmetic becomes the bottleneck.
