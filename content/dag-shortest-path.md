# Shortest path in a DAG

## Intuition

A directed acyclic graph has a topological order, a line-up in which every edge points forwards. Relaxing vertices in that order means every predecessor is finalised before the vertex itself is reached, so its distance is already correct when its turn comes. No priority queue and no repeated rounds are needed.

The topological order does the job the heap does in Dijkstra. Because nothing feeds back into an earlier vertex, negative edge weights are perfectly safe. Each vertex is visited once and each outgoing edge relaxed once.

On the canvas, watch vertices light up strictly left to right along the order. Vertices the source cannot reach have no distance and are skipped without relaxing anything.

## Pseudocode

```text
procedure DAG-SHORTEST-PATH(graph, s)
  order <- TOPOLOGICAL-SORT(graph)
  dist[s] <- 0
  for each u in order
    if dist[u] undefined then continue
    for each edge (u -> v, weight)
      if dist[u] + weight < dist[v] (or dist[v] undefined)
        dist[v] <- dist[u] + weight
  return dist
```

## Complexity

- Topological sorting costs `O(V + E)`, and the relaxation pass touches each vertex and edge once, so the whole method is `O(V + E)`.
- Nothing depends on the edge values, so best, average and worst coincide.
- Space is `O(V)` for the distance map and the order; the sort needs only a visited set of the same size.

## When to use

- Any weighted DAG: dependency chains, task schedules, dynamic-programming state graphs.
- Negative weights without cycles, where Dijkstra is unsafe and Bellman-Ford is slower.
- Critical-path or longest-path problems, by negating the weights.
- If the graph may contain cycles, fall back to Dijkstra or Bellman-Ford.

## Pitfalls

- A graph with a cycle yields an invalid order and silently wrong distances; validate acyclicity first.
- Without the guard, `undefined + w` is `NaN` and fails every comparison; the guard makes that skip explicit instead of accidental.
- Vertices before the source in the order are unreachable and must stay undefined.
- Sorting on reversed edges flips the order and breaks the invariant.
