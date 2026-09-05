# Unique paths with obstacles

## Intuition

Counting routes across an open grid is a one-line change from the minimum cost page: replace `min` with `+`, and each cell holds the number of ways in rather than the cheapest way in. The version worth studying has walls in it.

A blocked cell is not a special case. It holds zero, because zero routes reach a square you may not stand on, and zero is an ordinary count. It then flows onward like any other number: the cell to its right adds zero from the left, the cell below adds zero from above. Nothing in the recurrence needs to know an obstacle was involved.

Watch what that does on the edges. Every cell in row 0 has one way in, from its left neighbour, so a single wall there zeroes the rest of the row; the same holds down column 0. Cells further in have two ways in and recover, which is why a wrong base case shows on the edges first.

## Pseudocode

```text
procedure UNIQUE-PATHS(blocked)
  dp[r][c] := 0 for every cell
  for r := 0 to R - 1 do
    for c := 0 to C - 1 do
      if blocked[r][c] then continue          // stays 0
      if r = 0 and c = 0 then dp[0][0] := 1; continue
      up   := dp[r - 1][c] if r > 0 else 0
      left := dp[r][c - 1] if c > 0 else 0
      dp[r][c] := up + left
  return dp[R - 1][C - 1]
```

## Complexity

Each cell is decided once from two already-final neighbours, so time is `R·C` wherever the walls sit: obstacles remove work from no cell, they only change the number stored. Space is `R·C`, but a row depends only on the row above, so one row of `C` counts suffices.

## When to use

Counting rather than optimising, whenever the moves are monotone: lattice paths, staircase walks, alignments restricted to advance. Blocked squares and forbidden choices all become the same zero.

## Pitfalls

Setting `dp[0][0] := 1` before checking whether the start is itself blocked invents a route out of a wall. Filling the first row and column with 1 is right only on an open grid, and is the commonest way this problem is got wrong. Counts also grow fast: an open 20×20 grid has over 35 billion routes, well past a 32-bit integer.
