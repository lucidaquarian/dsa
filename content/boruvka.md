# Borůvka's MST

## Intuition

Borůvka's algorithm builds a minimum spanning tree in rounds. Every component looks at all edges leaving it and picks the cheapest; all chosen edges are then added at once. Each component merges with at least one neighbour, so the number of components at least halves every round.

The cheapest edge leaving a component is safe by the cut property, and that holds for every component simultaneously. A disjoint-set structure identifies which component each endpoint belongs to and performs the merges. When two components choose the same edge, the second `union` returns `false` and the edge is not added twice.

On the canvas, watch the whole graph act at once: each coloured component highlights its cheapest outgoing edge, then all of them snap together in one step. Early rounds are busy with many small merges; later rounds involve a few large components.

## Pseudocode

```text
procedure BORUVKA(graph)
  dsu <- MAKE-SET(V); mst <- []; components <- V
  while components > 1
    cheapest <- empty map from component to edge
    for each edge e = (u, v, w)
      a <- FIND(u); b <- FIND(v)
      if a = b then continue
      for each c in {a, b}
        if cheapest[c] absent or w < cheapest[c].weight
          cheapest[c] <- e
    for each e in cheapest
      if UNION(e.from, e.to)
        append e to mst; components <- components - 1
  return mst
```

## Complexity

- Each round scans every edge with two near-constant `find` calls, costing `O(E)`.
- Every component merges with at least one other per round, so there are at most `log V` rounds, giving `O(E log V)`.
- The halving argument holds for any input, so best, average and worst coincide.
- Space is `O(V)` for the disjoint-set arrays, the `cheapest` map and the output; the edge list is neither copied nor sorted.

## When to use

- Parallel or distributed settings, since every component's choice within a round is independent.
- Graphs where sorting edges is costly but a full scan is cheap, such as GPU workloads.
- As the opening rounds of hybrid algorithms that then switch to Prim's on the reduced graph.
- For simple sequential code, Kruskal's or Prim's is easier to reason about.

## Pitfalls

- With equal weights, components can pick different cheapest edges that together form a cycle; a strict tie-break by edge index is needed.
- A disconnected graph never reaches one component, so the loop must also stop when no component finds an outgoing edge.
- Keying `cheapest` on the raw endpoint instead of `find` breaks once vertices have merged.
- Merging during the scan rather than after it changes component identities mid-round and invalidates earlier choices.
