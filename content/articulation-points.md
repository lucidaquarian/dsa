# Articulation points

## Intuition

An articulation point, or cut vertex, is a node whose removal splits the graph into more pieces. In a road network it is the junction that isolates a village when it closes.

Deleting each node and re-running a search costs O(V·(V + E)). One depth-first search does better: number each node as it is discovered, and track the earliest discovery number its subtree can reach using tree edges and at most one back edge. That is the low-link.

The rule falls out. For a non-root `u` with child `v`, if `v`'s subtree reaches nothing discovered before `u`, every route out of it passes through `u`. The root has no parent to be cut from, so it counts exactly when it has more than one child.

On the canvas, watch the two numbers on each node, and a node turn red once a branch below it is shown to have no way around.

## Pseudocode

```text
procedure ARTICULATION(graph)
  time ← 0; cut ← {}
  procedure DFS(u, incoming)
    d[u] ← low[u] ← time; time ← time + 1
    children ← 0
    for each edge e = (u, v)
      if e = incoming then continue          // the edge we came in on
      if v is discovered
        low[u] ← min(low[u], d[v])            // back edge
      else
        children ← children + 1
        DFS(v, e)
        low[u] ← min(low[u], low[v])
        if incoming ≠ none and low[v] ≥ d[u] then add u to cut
    if incoming = none and children > 1 then add u to cut
  for each s in nodes
    if s is undiscovered then DFS(s, none)
  return cut
```

## Complexity

One search visits each node once and each edge twice, once from each end, so time is O(V + E) in every case. Space is O(V): two numbers per node and the recursion.

## When to use

- Finding single points of failure, and the biconnected blocks between them.
- As a building block: the same search finds bridges, and the block-cut tree answers many connectivity questions at once.
- For edges rather than nodes, use bridges.

## Pitfalls

- Forget the root rule and every root with two branches is missed.
- Skip the parent *edge*, not the parent node: a second edge to it is a genuine back edge.
- The test is `low[v] ≥ d[u]` here but `low[v] > d[u]` for bridges; swapping them is the classic mistake.
