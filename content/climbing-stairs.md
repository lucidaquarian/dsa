# Climbing stairs

## Intuition

A staircase has `n` steps and each move climbs one or two. The question is how many distinct move sequences reach the top. The last move onto step `i` came from step `i - 1` or step `i - 2`, so the number of ways to reach `i` is the sum of the ways to reach those two.

That is the Fibonacci recurrence with different base cases: one way to stand on step 0 (do nothing) and one way to reach step 1. This is a counting problem rather than an optimisation, so the table stores counts, not best values.

On the canvas, watch the `ways` table fill left to right. Each new cell is the sum of the two highlighted cells before it, and the values grow quickly: `1, 1, 2, 3, 5, 8, ...`.

## Pseudocode

```text
procedure CLIMB-STAIRS(n)
  ways[0] := 1
  ways[1] := 1
  for i := 2 to n do
    ways[i] := ways[i - 1] + ways[i - 2]
  return ways[n]
```

## Complexity

- One pass from `2` to `n` with constant work per step gives `O(n)` time; no input structure changes the work, so best, average and worst are identical.
- Space is `O(n)` for the table. Only the two most recent cells are read, so two variables would bring this to `O(1)`.
- The answer equals `F(n + 1)`, which grows exponentially, so arithmetic overflows safe integers long before the loop becomes slow.

## When to use

- Counting paths where each step chooses from a small fixed set of moves.
- As the first counting DP: it generalises directly to step sizes `{1, 2, 3}` or any allowed set.
- Reach for coin change (count ways) when order should not matter.
- Reach for the closed form or matrix method when `n` is very large.

## Pitfalls

- Setting `ways[0] = 0` undercounts everything; the empty sequence is a valid way to be at the bottom.
- This counts ordered sequences, so `1 then 2` and `2 then 1` differ; for unordered combinations the recurrence is wrong.
- Values exceed `Number.MAX_SAFE_INTEGER` near `n = 78`.
- For `n = 0` or `n = 1` the loop does not run and the seeded table must be correct.
