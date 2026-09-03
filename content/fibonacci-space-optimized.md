# Fibonacci: two variables

## Intuition

The tabulated Fibonacci table is read only at positions `i - 1` and `i - 2`. Everything earlier is dead weight. If two variables hold the last two values, the whole array can be discarded.

Each iteration slides a window of size two along the sequence: the old `b` becomes the new `a`, and the old `a + b` becomes the new `b`. The simultaneous assignment does both moves at once, so no temporary is needed.

On the canvas, watch the pair of values shuffle forward. The sum is always formed from the same two slots and no history accumulates. This rolling-window pattern reappears in climbing stairs and the one-row knapsack.

## Pseudocode

```text
procedure FIB(n)
  a := 0
  b := 1
  for i := 2 to n do
    (a, b) := (b, a + b)
  if n = 0 then
    return a
  return b
```

## Complexity

- The loop runs `n - 1` iterations of constant work, so time is `O(n)` in the best, average and worst case; a single numeric input offers no case variation.
- Space is `O(1)`: two numbers and a loop counter, independent of `n`.
- This ends the Fibonacci series of methods: exponential recursion, then linear time with linear space, then linear time with constant space.

## When to use

- When only `F(n)` is needed rather than the whole sequence.
- Whenever a one-dimensional DP depends on a fixed number of previous entries; the same trick applies.
- Reach for tabulation when earlier values must be kept for reconstruction or reporting.
- Reach for fast doubling or matrix exponentiation when `n` is huge and `O(n)` is too slow.

## Pitfalls

- Updating `a` before computing `a + b` uses the new `a` and corrupts the sequence.
- The special case `n = 0` returns `a`, not `b`; forgetting it yields `1` instead of `0`.
- Results overflow `Number.MAX_SAFE_INTEGER` around `n = 79`; use `BigInt` beyond that.
- Dropping the history means nothing can be reconstructed afterwards.
