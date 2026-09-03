# Minimum cost path

## Intuition

A grid of non-negative costs must be crossed from the top-left corner to the bottom-right, moving only down or right. A route costs the sum of its cells.

A cell can only be entered from above or from the left. The cheapest way to reach it is its own cost plus the cheaper of those two. Filling row by row ensures both neighbours are finished first.

On the canvas, watch the table fill in reading order. Each cell highlights its up and left neighbours, keeps the smaller and adds its own cost. Recording the winner lets a reconstruction pass walk from the bottom-right back to the start.

## Pseudocode

```text
procedure MIN-COST-PATH(cost)
  dp := copy of cost
  for r := 0 to R - 1 do
    for c := 0 to C - 1 do
      if r = 0 and c = 0 then continue
      up := dp[r - 1][c] if r > 0 else infinity
      left := dp[r][c - 1] if c > 0 else infinity
      dp[r][c] := dp[r][c] + min(up, left)
  return dp[R - 1][C - 1]
```

## Complexity

- Every cell is visited once with constant work, so time is `O(R·C)`; the grid values never change the number of steps, so best, average and worst are equal.
- Space is `O(R·C)` for the `dp` copy, kept whole so the path can be reconstructed.

## When to use

- Grid routing with monotone moves: seam carving, alignment scores, lattice paths.
- The same shape counts unique paths when `min` becomes `+`.
- Reach for Dijkstra when moves in all four directions are allowed, since the dependency order then breaks.

## Pitfalls

- Treating the top-left cell as free is wrong; its cost belongs to every path.
- Any fill order that visits a cell before its up and left neighbours gives wrong answers.
- An empty grid breaks `cost[0].length`.
