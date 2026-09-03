# Kruskal's MST

## Intuition

A minimum spanning tree connects all vertices of a weighted graph with the cheapest possible total weight. Kruskal's method works edge by edge: consider edges from lightest to heaviest and keep each one unless it would close a cycle.

The cut property justifies this: the lightest edge crossing any partition of the vertices belongs to some minimum spanning tree, and an edge whose endpoints are already connected can only add a cycle. A disjoint-set structure answers the connectivity question in near-constant time. Once `V - 1` edges are accepted the tree is complete and the loop stops.

On the canvas, watch the sorted edge list and the components merging as accepted edges are drawn in. Rejected edges are those whose endpoints already share a colour. The forest grows in many places at once, unlike Prim's single expanding blob.

## Pseudocode

```text
procedure KRUSKAL(graph)
  dsu <- MAKE-SET(V)
  mst <- []
  edges <- all edges sorted by weight ascending
  for each e in edges
    if FIND(e.from) = FIND(e.to) then continue
    UNION(e.from, e.to)
    append e to mst
    if |mst| = V - 1 then break
  return mst
```

## Complexity

- Sorting the edges costs `O(E log E)` and dominates; since `E ≤ V²` this equals `O(E log V)` up to a constant.
- The scan performs at most `2E` finds and `V - 1` unions, effectively linear with path compression and union by rank.
- The early break helps in practice, but the sort has already happened, so best, average and worst stay `O(E log E)`.
- Space is `O(V)` for the disjoint-set arrays and the output; the sorted copy is temporary.

## When to use

- Sparse graphs given as an edge list, where one sort is cheap and adjacency structure is not needed.
- Edges that already arrive sorted, which makes the method almost linear.
- Prim's suits dense adjacency-list graphs; Borůvka's suits parallel settings.
- Stopping after `k` merges yields single-linkage clustering.

## Pitfalls

- A naive visited set instead of union-find makes the cycle check linear and the whole method quadratic.
- A disconnected graph never reaches `V - 1` edges; the result is a spanning forest, not an error.
- Equal weights are fine, but the output then depends on sort order, so a stable sort keeps runs deterministic.
- Forgetting the early break wastes a pass over the heaviest edges.
