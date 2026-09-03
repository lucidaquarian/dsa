# Count islands

## Intuition

An island is a maximal group of land cells joined by up, down, left or right steps; counting them is connected components on a grid.

The scan visits cells in row-major order. Each unseen land cell is a new island: the count rises and a breadth-first search marks every land cell reachable from it, marking on enqueue so none is queued twice.

On the canvas, watch the cursor sweep row by row; on unmarked land a level-by-level fill spreads, and the counter rises only when a fill starts.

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

The scan touches all R·C cells, and each land cell enters a queue once with four neighbour checks, so the total is O(R·C) for best, average and worst; input shape changes the count, not the work. Space is O(R·C) for the `seen` set and the queue.

## When to use

- Counting regions in images or game boards.
- Grids where adjacency lists waste memory.
- Use union-find when cells turn from water to land one at a time and the count is needed after each change.
- Use flood fill for one region from a known seed.

## Pitfalls

- Marking on dequeue allows duplicates.
- Diagonals are not connected; eight-way islands need four more offsets.
- String keys such as `"r,c"` are slow; use a boolean grid.
- The array `shift` shown is O(n) per call; use a head index.
