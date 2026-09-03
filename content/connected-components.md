# Connected components

## Intuition

In an undirected graph, a connected component is a maximal set of nodes where every pair is joined by a path. Labelling components answers whether two nodes can reach each other and how many pieces a network has.

The method starts a traversal from every node not yet labelled. Each start receives a fresh number, and a stack-driven depth-first sweep stamps it on everything reachable. Since edges are undirected, everything reached can also reach the start, so one sweep captures the whole component.

On the canvas, watch each colour spread from its seed until it stalls. The outer loop skips past labelled nodes to the next seed and a new colour begins. The number of colours is the component count.

## Pseudocode

```text
procedure COMPONENTS(graph)
  comp ← {}
  count ← 0
  for each s in nodes(graph)
    if s in comp then continue
    count ← count + 1
    stack ← [s]
    while stack is not empty
      u ← pop(stack)
      if u in comp then continue
      comp[u] ← count
      for each v in neighbours(u)
        push(stack, v)
  return comp
```

## Complexity

The outer loop touches every node, and each sweep labels a node once and scans its edges once, so the total across all components is O(V + E) whether the graph is one piece or V isolated nodes. There is no early exit, so best, average and worst coincide. Space is O(V) for the label map plus a stack holding at most one entry per edge endpoint.

## When to use

- Counting clusters or disconnected sub-networks in undirected graphs.
- Preprocessing before algorithms that assume connectivity.
- Use union-find when edges arrive incrementally between queries.
- For directed graphs, use strongly connected components instead.

## Pitfalls

- On a directed graph this gives reachability sets, not components.
- Neighbours are pushed unchecked, so duplicates rely on the pop-time test.
- Isolated nodes are components too and each gets a number.
- Recursing instead of using a stack risks overflow on large components.
