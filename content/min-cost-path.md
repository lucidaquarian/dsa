# Minimum cost path

## Intuition

A grid of non-negative costs must be crossed from the top-left corner to the bottom-right, moving only down or right. A route's cost is the sum of the cells it passes through, and the task is the cheapest route.

A cell can only be entered from above or from the left. If the cheapest way to reach both neighbours is known, the cheapest way to reach this cell is its own cost plus the smaller of the two. Filling row by row ensures both neighbours are finished first. The first row and column have one neighbour each, which the `Infinity` sentinel handles.

On the canvas, watch the table fill in reading order. Each cell highlights its up and left neighbours, keeps the smaller and adds its own cost. Recording the winning neighbour lets a reconstruction pass walk from the bottom-right back to the start.

## Pseudocode

```text
procedure MIN-COST-PATH(cost)
  dp := copy of cost
  for r := 0 to R - 1 do
    for c := 0 to C - 1 do
      if r = 0 and c = 0 then continue
      up   := dp[r - 1][c] if r > 0 else infinity
      left := dp[r][c - 1] if c > 0 else infinity
      dp[r][c] := dp[r][c] + min(up, left)
  return dp[R - 1][C - 1]
```

## Complexity

- Every cell is visited once with constant work, so time is `O(R·C)`; the grid values never change the number of steps, so best, average and worst are equal.
- Space is `O(R·C)` for the `dp` copy, kept whole so the path can be reconstructed.
- Only the previous row is read while filling the current one, so a rolling row would give `O(C)` space without reconstruction.

## When to use

- Grid routing with monotone moves: seam carving, alignment scores, lattice paths.
- The same shape counts unique paths when `min` becomes `+` and costs become counts.
- Reach for Dijkstra when moves in all four directions are allowed, since the down-right dependency order then breaks.
- Reach for a rolling row when the grid is large and only the cost matters.

## Pitfalls

- Treating the top-left cell as free is wrong; its cost belongs to every path.
- Negative costs work in this recurrence but break any comparison with Dijkstra.
- Any fill order that visits a cell before its up and left neighbours gives wrong answers.
- An empty grid breaks `cost[0].length`; validate dimensions first.
