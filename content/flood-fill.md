# Flood fill

## Intuition

Flood fill recolours a connected region of a grid, the way a paint bucket fills an enclosed area. The region is every cell reachable from the start through same-coloured neighbours, moving up, down, left or right.

The grid is an implicit graph: cells are nodes and adjacent matching cells are edges. A stack-driven depth-first search explores it without building adjacency lists. Each popped cell is checked for bounds and colour, painted, and its four neighbours pushed. Painting a cell is also what marks it visited, provided the new colour differs from the old.

On the canvas, watch the fill snake along one direction, then backtrack at a wall or a differently coloured cell. The stack holds the pending neighbours of every painted cell on the current path.

## Pseudocode

```text
procedure FLOOD-FILL(grid, r, c, colour)
  old ← grid[r][c]
  if old = colour then return
  stack ← [(r, c)]
  while stack is not empty
    (i, j) ← pop(stack)
    if (i, j) is outside the grid then continue
    if grid[i][j] ≠ old then continue
    grid[i][j] ← colour
    push (i+1, j), (i-1, j), (i, j+1), (i, j-1) onto stack
```

## Complexity

Each cell is painted at most once and pushes four neighbours, so work is a constant times the cell count: O(R·C) for best, average and worst. A small region finishes quickly, but the bound must cover a grid that is entirely one colour. Space is O(R·C) because the stack can hold several entries per cell before they are popped and rejected.

## When to use

- Paint-bucket fills, region selection and maze region marking.
- Grid problems where a region must be enumerated without building a graph.
- Use breadth-first search when distance from the seed matters.
- Use scanline fill when memory is tight; it pushes far fewer entries.

## Pitfalls

- Omitting the `old = colour` guard loops forever, since painted cells still match.
- Checking bounds after indexing rather than before throws on edge cells.
- The stack grows large on open grids because neighbours are pushed unconditionally.
- Diagonal cells are not neighbours here; eight-way fills need four more pushes.
