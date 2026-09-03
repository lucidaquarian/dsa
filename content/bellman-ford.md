# Bellman-Ford

## Intuition

Bellman-Ford computes single-source shortest paths even when some edge weights are negative, something Dijkstra cannot handle. Instead of choosing vertices greedily, it relaxes every edge in the graph, then repeats the sweep. After `k` rounds every shortest path using at most `k` edges is correct, and a shortest path never needs more than `V - 1` edges.

The one idea is that relaxation is safe to apply in any order; it only ever lowers a distance towards the true value. Sweeping all edges `V - 1` times therefore guarantees convergence. This version also stops early when a whole round changes nothing, and finishes with one extra sweep: if any edge can still be relaxed, a negative cycle is reachable from the source and `null` is returned.

On the canvas, watch each round pass over the full edge list. Distances settle in waves that roughly follow path length, and the `changed` flag shows whether another round is needed. Vertices with no distance yet are skipped, since relaxing from an unreached vertex is meaningless.

## Pseudocode

```text
procedure BELLMAN-FORD(graph, s)
  dist[s] <- 0
  for round <- 1 to V - 1
    changed <- false
    for each edge (u, v, w)
      if dist[u] undefined then continue
      if dist[u] + w < dist[v] (or dist[v] undefined)
        dist[v] <- dist[u] + w
        changed <- true
    if not changed then break
  for each edge (u, v, w)
    if dist[u] defined and dist[u] + w < dist[v]
      return null   (reachable negative cycle)
  return dist
```

## Complexity

- Each round scans all `E` edges, and up to `V - 1` rounds may be needed, so average and worst cases are `O(V·E)`.
- The best case is `O(E)`: when the edge order already respects the shortest-path structure, the first round fixes every distance and the second round sees no change and breaks.
- The final detection pass adds a single `O(E)` sweep, which does not change the bound.
- Space is `O(V)` for the distance map; the edge list is the input, not extra storage.

## When to use

- Graphs with negative edge weights, such as currency arbitrage or cost models with rebates.
- When detecting a reachable negative cycle is itself the goal.
- On dense or large graphs with non-negative weights, Dijkstra is much faster; on a DAG, the topological-order method is linear.
- As the reweighting step inside Johnson's all-pairs algorithm on sparse graphs.

## Pitfalls

- Running exactly `V - 1` rounds without the `changed` check wastes time on graphs that converge early.
- Relaxing from an unreached vertex would treat its distance as `0`; the `undefined` guard prevents that.
- Returning `null` reports only that a negative cycle is reachable from `s`, not which vertices it affects.
- Distances on vertices downstream of a negative cycle are meaningless, even if they look finite after the loop.
