# Dijkstra's shortest paths

## Intuition

Dijkstra's algorithm finds the cheapest route from a source to every other vertex when all edge weights are non-negative. Distances grow outward from the source, and the key observation is that the unsettled vertex with the smallest tentative distance can never be improved: any other path to it would have to pass through a vertex that is already at least as far away.

That observation turns the search into a greedy loop driven by a min-heap. Pop the closest vertex, mark it done, and relax its outgoing edges. When a relaxation lowers a neighbour's distance, the new pair is pushed onto the heap; stale entries for the same vertex simply get skipped later because the `done` set already contains it.

On the canvas, watch the tentative distances shrink as edges are relaxed, and note which vertex the heap chooses next. Settled vertices are never revisited, and a vertex may sit in the heap several times with different priorities before its smallest one wins.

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

- Each successful relaxation pushes one heap entry, so there are at most `E` pushes and `E` pops, each costing `O(log V)` on a heap whose useful size is bounded by the vertex count.
- Every vertex is settled once, contributing `O(V log V)` for its pops, which gives `O((V + E) log V)` in every case; the structure has no input-dependent shortcut, so best, average and worst coincide.
- Space is `O(V)` for `dist`, `done` and the live entries in the heap.

## When to use

- Single-source shortest paths on graphs with non-negative weights: road networks, latency maps, weighted grids.
- When only one target matters, stop as soon as it is popped, or switch to A* with an admissible heuristic.
- Use Bellman-Ford if any edge weight is negative, and plain BFS if all weights are equal.
- Use 0-1 BFS for weights restricted to `0` and `1`; it avoids the logarithmic factor entirely.

## Pitfalls

- A single negative edge breaks the greedy guarantee; a settled vertex may later have a cheaper path that is never applied.
- Omitting the `done` check either re-processes stale heap entries or, in some variants, corrupts already-final distances.
- Comparing against a missing `dist` entry needs an explicit `Infinity` default, otherwise the comparison silently fails.
- Pushing duplicates is fine, but a heap without lazy deletion can grow to `E` entries; a decrease-key heap keeps it at `V`.
