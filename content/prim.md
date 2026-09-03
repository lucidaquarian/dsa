# Prim's MST

## Intuition

Prim's algorithm grows a minimum spanning tree outward from one start vertex. At each step it takes the lightest edge leaving the tree that reaches a vertex not yet included, so the tree stays connected throughout, unlike Kruskal's scattered forest.

The cut property makes this safe: the lightest edge crossing the boundary between tree and non-tree vertices always belongs to a minimum spanning tree. A min-heap keyed on edge weight keeps that boundary sorted. When a vertex joins, its edges to outside vertices are pushed; edges popped later whose far end is already inside are discarded.

On the canvas, watch the tree expand as one contiguous region. The highlighted pop is always the cheapest crossing edge, and stale entries are visibly skipped when both endpoints are already tree-coloured.

## Pseudocode

```text
procedure PRIM(graph, start)
  inTree <- {start}
  pq <- min-heap of (weight, e) for each edge e at start
  mst <- []
  while pq not empty and |inTree| < V
    (_, e) <- pop-min(pq)
    v <- endpoint of e not in inTree
    if v in inTree then continue
    add v to inTree
    append e to mst
    for each edge f at v
      if other end of f not in inTree
        push (f.weight, f) onto pq
  return mst
```

## Complexity

- Each edge is pushed at most twice, once per endpoint, and each push or pop costs `O(log E)`, which is `O(log V)` since `E ≤ V²`, giving `O(E log V)`.
- The heap work has no input-dependent shortcut, so best, average and worst coincide.
- The heap can hold up to `E` entries at once, so space is `O(V + E)`, more than Kruskal's `O(V)`.
- A Fibonacci heap with decrease-key reaches `O(E + V log V)` in theory.

## When to use

- Dense graphs stored as adjacency lists, where sorting all edges is wasteful.
- Building a tree incrementally from a chosen root, such as growing a network from a hub.
- Kruskal's is simpler on sparse edge lists; Borůvka's parallelises better.
- On complete graphs an array-based `O(V²)` Prim's without a heap is faster still.

## Pitfalls

- Pushing edges to vertices already inside is unavoidable, but forgetting to skip them on pop creates cycles.
- A disconnected graph empties the heap early and yields only the start vertex's component.
- Keying the heap on vertex distance instead of edge weight turns the method into Dijkstra.
- Tie order among equal weights decides which tree comes out, so a deterministic heap matters.
