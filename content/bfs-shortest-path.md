# Shortest path (unweighted, BFS)

## Intuition

When every edge costs the same, the shortest path from `s` to `t` is the one with the fewest edges. Breadth-first search discovers vertices in order of distance from `s`, so the first time `t` is dequeued the route recorded to it is already optimal.

The queue processes all vertices at distance `d` before any at `d + 1`. The `parent` map both marks a vertex as seen and remembers which vertex reached it first, which is enough to rebuild the path by walking back from `t`.

On the canvas, watch the frontier expand in rings from the source, halt as soon as `t` leaves the queue, then trace the path backwards through parent pointers.

## Pseudocode

```text
procedure SHORTEST-PATH(graph, s, t)
  parent[s] <- none
  queue <- [s]
  while queue not empty
    u <- dequeue(queue)
    if u = t then break
    for each v in neighbours(u)
      if v in parent then continue
      parent[v] <- u
      enqueue(queue, v)
  path <- []
  for x <- t; x defined; x <- parent[x]
    prepend x to path
  return path if path[0] = s else []
```

## Complexity

- Each vertex enters the queue at most once and each adjacency list is scanned once, giving `O(V + E)` in every case; the early break only reduces work.
- The `parent` map and queue hold at most `V` entries, so space is `O(V)`.
- Reconstruction walks at most `V` pointers, within the same bound.

## When to use

- Unweighted graphs or equal-cost edges: grid mazes, puzzle state spaces, social hops.
- When only the hop count matters, not a weighted cost.
- Reach for Dijkstra with varying non-negative weights, or 0-1 BFS with weights of only `0` and `1`.

## Pitfalls

- Marking a vertex on dequeue instead of enqueue floods the queue with duplicates.
- Forgetting to seed `parent[s]` makes the reconstruction loop overshoot.
- `shift()` on a plain array is linear per call; a head index keeps the bound.
- If `t` is unreachable the rebuilt path does not start at `s`; that final check returns the empty result.
