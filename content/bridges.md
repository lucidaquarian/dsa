# Bridges (cut edges)

## Intuition

A bridge is an edge that lies on no cycle: remove it and the graph falls into more pieces. Every edge of a tree is a bridge, and no edge of a cycle is one.

The search is the same as for articulation points. Discovery numbers say when each node was first reached, and the low-link of a node is the earliest discovery number its subtree can reach, following tree edges and at most one back edge. For a tree edge from `u` down to `v`, the subtree at `v` has a way around that edge exactly when it can reach `u` or anything discovered before it. So the edge is a bridge when `low[v] > d[u]` — strictly greater, because reaching `u` itself is enough to survive.

On the canvas, watch a back edge lower the numbers along the path it closes, and watch edges turn red when the branch below them is shown to have no other way up.

## Pseudocode

```text
procedure BRIDGES(graph)
  time ← 0; found ← []
  procedure DFS(u, incoming)
    d[u] ← low[u] ← time; time ← time + 1
    for each edge e = (u, v)
      if e = incoming then continue                 // not the edge we came in on
      if v is discovered
        low[u] ← min(low[u], d[v])                  // back edge
      else
        DFS(v, e)
        low[u] ← min(low[u], low[v])
        if low[v] > d[u] then append e to found
  for each s in nodes
    if s is undiscovered then DFS(s, none)
  return found
```

## Complexity

One depth-first search: every node is entered once and every edge examined twice, once from each end, so time is O(V + E) in every case. Space is O(V) for the numbers and the recursion.

## When to use

- Finding the edges whose failure disconnects a network, and the 2-edge-connected components left when they are removed.
- Before building a bridge tree, which turns the graph into a tree of components and makes many path questions easy.
- For nodes rather than edges, use articulation points.

## Pitfalls

- Excluding the parent *node* rather than the *edge* hides a genuine second edge between the same pair, which is what stops that pair from being bridges.
- The comparison is strict: `low[v] ≥ d[u]` is the articulation-point rule and marks far too many edges.
- Bridges are an undirected notion; on a directed graph the question to ask is about strongly connected components instead.
