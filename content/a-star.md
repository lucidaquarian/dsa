# A* on a grid maze

## Intuition

A* finds a shortest path from a start cell to a goal cell while exploring far fewer cells than Dijkstra. It keeps Dijkstra's exact cost so far, `g`, but orders the open set by `g + h`, where `h` estimates the remaining distance. On a four-directional grid the Manhattan distance is the natural estimate.

A heuristic that never overestimates keeps the result optimal while steering the search towards the goal. Promising cells are expanded first; cells leading away sink in the heap and are often never examined. The `closed` set prevents re-expansion and the `parent` map records the path.

On the canvas, watch the expansion form a lopsided blob leaning towards the goal rather than a symmetric ring. A dead end briefly widens the frontier before it recovers. The search ends when the goal is popped, not when first seen.

## Pseudocode

```text
procedure A-STAR(graph, s, t)
  g[s] <- 0
  open <- min-heap containing (h(s, t), s)
  closed <- empty set
  while open not empty
    (_, u) <- pop-min(open)
    if u = t then return RECONSTRUCT(parent, t)
    if u in closed then continue
    add u to closed
    for each edge (u -> v, weight)
      ng <- g[u] + weight
      if ng < g[v] (or g[v] undefined)
        g[v] <- ng; parent[v] <- u
        push (ng + h(v, t), v) onto open
  return []
```

## Complexity

- With no useful guidance A* degenerates into Dijkstra: up to `E` heap pushes and pops at `O(log V)` each, so average and worst are `O(E log V)`.
- Best case is `O(E)`: a perfect heuristic walks almost straight to the goal and the heap stays tiny, so each operation is effectively constant.
- Space is `O(V)` for `g`, `parent`, `closed` and the live heap entries.

## When to use

- Point-to-point pathfinding on grids and maps where a cheap admissible estimate exists.
- Game AI, robotics and route planning with many start-goal queries on one map.
- Without a sensible heuristic use Dijkstra; for all-pairs queries use Floyd-Warshall.

## Pitfalls

- An overestimating heuristic, such as Manhattan distance with diagonal moves allowed, can return a non-optimal path.
- Returning when the goal is first discovered rather than popped also breaks optimality.
- Forgetting the `closed` check re-expands cells and inflates the heap.
- If the heuristic is not consistent, a closed cell may later deserve a better `g`; this version keeps it closed.
