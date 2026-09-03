# Cycle detection (directed)

## Intuition

A directed graph has a cycle when some sequence of edges, followed in their direction, returns to its start. Detecting this is the gate before topological sorting, dependency resolution and deadlock analysis.

White-gray-black colouring makes the test precise. A node is white until discovered, gray while its depth-first call is open, and black once fully explored. A gray neighbour lies on the current path, so following the edge would close a loop. A black neighbour is harmless; that subgraph was already checked.

On the canvas, the gray chain is the live path. A cycle is reported the instant an edge points from the end of that chain back into it; otherwise nodes turn black as the chain unwinds.

## Pseudocode

```text
procedure HAS-CYCLE(graph)
  colour ← {}
  procedure DFS(u)
    colour[u] ← gray
    for each v in neighbours(u)
      if colour[v] is gray then return true
      if v not in colour and DFS(v) then return true
    colour[u] ← black
    return false
  for each s in nodes(graph)
    if s not in colour and DFS(s) then return true
  return false
```

## Complexity

Each node is coloured gray once and black once, and each outgoing edge is examined once, so a full search is O(V + E). An early cycle cuts the run short, but the bound is O(V + E) for best, average and worst because proving a graph acyclic requires the entire traversal. Space is O(V) for the colour map and a recursion stack as deep as the longest gray chain.

## When to use

- Validating a dependency graph before scheduling or sorting.
- Detecting deadlocks in wait-for graphs.
- Kahn's algorithm also reveals cycles, without recursion.
- For undirected graphs use the parent-edge check; here every edge looks like a back edge.

## Pitfalls

- A single visited set instead of two colours flags cross edges as cycles.
- Never turning gray to black on return makes later encounters look cyclic.
- Starting from one node misses cycles in unreachable parts.
- A self-loop is immediately a gray neighbour and is correctly reported.
