# Bellman-Ford

## Intuition

Bellman-Ford computes single-source shortest paths even when some edge weights are negative. Instead of choosing vertices greedily, it relaxes every edge in the graph and repeats the sweep. After `k` rounds every shortest path of at most `k` edges is correct, and no shortest path needs more than `V - 1` edges.

Relaxation is safe in any order because it only ever lowers a distance towards the true value. This version stops early when a round changes nothing, then runs one extra sweep: if any edge can still be relaxed, a negative cycle is reachable from the source and `null` is returned.

On the canvas, watch each round pass over the full edge list. Distances settle in waves, and the `changed` flag shows whether another round is needed.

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

- Each round scans all `E` edges and up to `V - 1` rounds may be needed, so average and worst are `O(V·E)`.
- Best case is `O(E)`: when the edge order already follows the shortest-path structure, round one fixes everything and round two breaks unchanged.
- The detection pass adds one `O(E)` sweep, within the bound; space is `O(V)` for the distance map.

## When to use

- Graphs with negative edge weights, such as currency arbitrage or cost models with rebates.
- When detecting a reachable negative cycle is itself the goal.
- With non-negative weights Dijkstra is far faster; on a DAG the topological-order method is linear.

## Pitfalls

- Running all `V - 1` rounds without the `changed` check wastes time on graphs that converge early.
- Relaxing from an unreached vertex would treat its distance as `0`; the `undefined` guard prevents that.
- `null` only reports that a negative cycle is reachable from `s`, not which vertices it affects.
- Distances downstream of a negative cycle are meaningless even if they look finite.
