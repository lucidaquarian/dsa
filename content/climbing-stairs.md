# Climbing stairs

## Intuition

A staircase has `n` steps and each move climbs one or two. How many distinct move sequences reach the top? The last move onto step `i` came from step `i - 1` or `i - 2`, so the ways to reach `i` are the sum of the ways to reach those two.

That is the Fibonacci recurrence with different base cases: one way to stand on step 0 (do nothing) and one way to reach step 1. It is a counting problem, so the table stores counts rather than best values.

On the canvas, watch the `ways` table fill left to right, each cell the sum of the two highlighted cells before it: `1, 1, 2, 3, 5, 8, ...`.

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
- Space is `O(n)` for the table; only the two most recent cells are read, so two variables would give `O(1)`.
- The answer equals `F(n + 1)`, which grows exponentially, so arithmetic overflows long before the loop becomes slow.

## When to use

- Counting paths where each step chooses from a small fixed set of moves.
- It generalises directly to step sizes `{1, 2, 3}` or any allowed set.
- Reach for coin change (count ways) when order should not matter.

## Pitfalls

- Setting `ways[0] = 0` undercounts everything; the empty sequence is a valid way to be at the bottom.
- This counts ordered sequences, so `1 then 2` and `2 then 1` differ.
- Values exceed `Number.MAX_SAFE_INTEGER` near `n = 78`.
