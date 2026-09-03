# Fibonacci: tabulation

## Intuition

Instead of starting at `fib(n)` and recursing downward, tabulation starts at the base cases and works upward. A one-dimensional table holds `dp[0] = 0` and `dp[1] = 1`; each later entry is the sum of the two before it.

The idea is that a subproblem depends only on smaller subproblems, so filling the table in increasing order guarantees the inputs are ready when needed. There is no recursion, no cache lookup and no repeated work.

On the canvas, watch the table fill left to right. Each step reads two cells and writes one; the two highlighted source cells slide along the array one position at a time.

## Pseudocode

```text
procedure FIB(n)
  dp[0] := 0
  dp[1] := 1
  for i := 2 to n do
    dp[i] := dp[i - 1] + dp[i - 2]
  return dp[n]
```

## Complexity

- The loop runs `n - 1` times with constant work each, so time is `O(n)`; the input is a single number, so best, average and worst coincide.
- Space is `O(n)` for the table, since every intermediate value is kept until the function returns.
- Against memoisation the constant factor is smaller: array indexing replaces map lookups and there is no call stack.

## When to use

- When all subproblems from `0` to `n` are needed, as they are for Fibonacci.
- When the whole sequence up to `n` should be returned or inspected afterwards.
- Reach for the two-variable version when only `F(n)` is wanted and memory matters.
- Reach for memoisation when the dependency order is irregular and hard to iterate.

## Pitfalls

- Starting the loop at `i = 1` or summing `dp[i - 1]` twice gives values that look plausible for small `n`.
- For `n = 0` the loop never runs, so the seeded `dp[0]` must already be correct.
- The table keeps values that are never read again; the animation shows only the last two cells being consulted.
- Results overflow safe integers near `n = 79`.
