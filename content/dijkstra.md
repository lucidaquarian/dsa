# Dijkstra's shortest paths

## Intuition

Dijkstra's algorithm finds the cheapest route from a source to every vertex when all edge weights are non-negative. The unsettled vertex with the smallest tentative distance can never be improved, because any other path to it would pass through a vertex that is already at least as far away.

That fact drives a greedy loop on a min-heap: pop the closest vertex, mark it done, relax its outgoing edges. A relaxation that lowers a neighbour's distance pushes a new heap entry; stale entries for a vertex already in `done` are skipped when popped.

On the canvas, watch tentative distances shrink as edges are relaxed and note which vertex the heap picks next. A vertex may sit in the heap several times before its smallest priority wins.

## Pseudocode

```text
procedure DIJKSTRA(graph, s)
  dist[s] <- 0
  pq <- min-heap containing (0, s)
  done <- empty set
  while pq not empty
    (d, u) <- pop-min(pq)
    if u in done then continue
    add u to done
    for each edge (u -> v, weight)
      nd <- d + weight
      if nd < dist[v] (or dist[v] undefined)
        dist[v] <- nd
        push (nd, v) onto pq
  return dist
```

## Complexity

- Each successful relaxation pushes one heap entry, so there are at most `E` pushes and pops at `O(log V)` each, plus one settling pop per vertex, giving `O((V + E) log V)`.
- Nothing in the loop depends on the input's shape, so best, average and worst coincide.
- Space is `O(V)` for `dist` and `done`; the lazy heap can hold up to `E` entries, so that figure assumes a decrease-key heap or a sparse graph.

## When to use

- Single-source shortest paths with non-negative weights: road networks, latency maps, weighted grids.
- For one target, stop when it is popped, or switch to A* with an admissible heuristic.
- Use Bellman-Ford if any weight is negative; BFS or 0-1 BFS when weights are uniform or only `0` and `1`.

## Pitfalls

- One negative edge breaks the greedy guarantee: a settled vertex may later receive a cheaper distance, but its new heap entry is skipped by `done`, so the improvement never propagates to its neighbours.
- Omitting the `done` check re-processes stale heap entries.
- Comparing against a missing `dist` entry needs an explicit `Infinity` default.
