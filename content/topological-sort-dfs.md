# Topological sort (DFS)

## Intuition

A topological order arranges the nodes of a directed acyclic graph so every edge points from earlier to later. The depth-first method obtains one almost as a by-product of a traversal.

The key fact concerns finish times. When depth-first search finishes a node, all its descendants have already finished, so a node finishes after everything it points to. Listing nodes by finish time puts successors before predecessors, and reversing that list yields a valid order. The code collects nodes in postorder and reverses at the end.

On the canvas, watch nodes being appended only when the search backs out of them. Sinks are appended first and sources last, so the reversed list begins with a node nothing depends on.

## Pseudocode

```text
procedure TOPO-DFS(graph)
  visited ← {}
  order ← []
  procedure DFS(u)
    add u to visited
    for each v in neighbours(u)
      if v not in visited then DFS(v)
    append u to order
  for each s in nodes(graph)
    if s not in visited then DFS(s)
  return reverse(order)
```

## Complexity

Every node is visited once and every outgoing edge examined once, so the traversal is O(V + E); the final reversal is O(V) and does not change the bound. There is no early exit, so best, average and worst are all O(V + E). Space is O(V) for the visited set, the output and a recursion stack whose depth can reach V on a chain.

## When to use

- Dependency ordering when a DFS is already being run for other reasons.
- Graphs where recursion depth is known to be small.
- Use Kahn's algorithm for cycle detection, level structure or deep graphs.
- Not applicable to undirected graphs, which have no topological order.

## Pitfalls

- No cycle detection: on cyclic input the returned order is silently invalid.
- Omitting the final reverse places dependencies after their dependants.
- A single start covers only its reachable part; the outer loop is required.
- Recursion depth equals the longest path and can overflow.
