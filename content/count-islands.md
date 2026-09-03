# Count islands

## Intuition

Given a grid of land and water, an island is a maximal group of land cells joined by up, down, left or right steps. Counting islands is connected components on an implicit grid graph.

The scan visits every cell in row-major order. Each unseen land cell is a new island: the count rises by one and a breadth-first search marks every land cell reachable from it. Cells are marked when enqueued, not dequeued, so none is queued twice. Seen cells are skipped later in the scan.

On the canvas, watch the cursor sweep row by row. When it lands on unmarked land, a level-by-level fill spreads across that island. The counter increments only at the start of each fill.

## Pseudocode

```text
procedure COUNT-ISLANDS(grid)
  seen ← {}
  count ← 0
  for each cell (r, c) in row-major order
    if grid[r][c] = 0 or (r, c) in seen then continue
    count ← count + 1
    queue ← [(r, c)]; add (r, c) to seen
    while queue is not empty
      (i, j) ← dequeue(queue)
      for each (ni, nj) in the four neighbours of (i, j)
        if (ni, nj) is outside the grid then continue
        if grid[ni][nj] = 0 or (ni, nj) in seen then continue
        add (ni, nj) to seen
        enqueue(queue, (ni, nj))
  return count
```

## Complexity

The outer scan touches all R·C cells, and each land cell enters a queue once with four neighbour checks, so the total is O(R·C) for best, average and worst. All water still costs the full scan and all land is one large fill; the input shape changes the island count, not the work. Space is O(R·C) for the `seen` set and a queue that can hold much of one island.

## When to use

- Counting connected regions in images, maps or game boards.
- Grids where building adjacency lists would waste memory.
- Use union-find when cells flip between land and water over time.
- Use flood fill directly when one region from a known seed is wanted.

## Pitfalls

- Marking on dequeue instead of enqueue allows duplicates.
- Diagonal neighbours are not connected; eight-way islands need four more offsets.
- String keys such as `"r,c"` are simple but slow; a boolean grid is faster.
- The array `shift` shown is O(n) per call; use a head index on large grids.
