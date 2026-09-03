# Fibonacci: memoization

## Intuition

Naive recursion solves the same Fibonacci subproblem many times. Memoisation keeps the top-down structure but adds a cache: before computing `fib(n)`, look it up; after computing it, store it. Each distinct argument is calculated once.

The recursion tree collapses into a single spine. The first descent goes all the way down to `fib(1)` and `fib(0)`, and every later call for a smaller argument returns immediately from the map.

On the canvas, watch the left branch being explored first and the memo filling in from the bottom. When each call visits its right branch, it hits the cache instantly, so the tree grows down one side only.

## Pseudocode

```text
procedure FIB(n, memo)
  if n <= 1 then
    return n
  if memo contains n then
    return memo[n]
  value := FIB(n - 1, memo) + FIB(n - 2, memo)
  memo[n] := value
  return value
```

## Complexity

- Only `n + 1` distinct arguments exist and each is computed once, so real calls are `O(n)`; cache hits cost `O(1)` and there are at most two per computed value.
- Best, average and worst are all `O(n)` because the cache depends only on `n`, not on any input shape.
- Space is `O(n)` for the map, plus a call stack that reaches depth `n` on the first descent.

## When to use

- When a recursive formulation is natural and only some subproblems are needed; memoisation computes exactly the reachable ones.
- When converting a slow recursive solution with minimal code change.
- Prefer tabulation when every subproblem is needed anyway and stack depth is a concern.
- Prefer the two-variable version for Fibonacci itself, which needs only the last two values.

## Pitfalls

- Creating a fresh `Map` inside each call instead of passing it down discards the cache and restores exponential time.
- Stack depth is still `n`; very large `n` overflows before the cache helps.
- Forgetting the `memo.set` silently reverts to naive recursion.
- Results overflow safe integers near `n = 79`, memoised or not.
