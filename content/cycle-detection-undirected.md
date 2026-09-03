# Cycle detection (undirected)

## Intuition

An undirected graph has a cycle if some edge closes a loop back to a node already reachable without it.

Depth-first search needs one refinement: every undirected edge is seen from both ends, so the edge used to enter a node reappears when that node scans its neighbours, and that is not a cycle. The code records each node's entry edge and only reports a cycle on meeting an entered neighbour through a different edge, so parallel edges count as a cycle.

On the canvas, the search stops the moment an edge lands on an entered node and is not the current node's entry edge.

## Pseudocode

```text
procedure HAS-CYCLE(graph)
  parentEdge ← {}
  procedure DFS(u)
    for each (edge, v) in neighbours(u)
      if v not in parentEdge
        parentEdge[v] ← edge
        if DFS(v) then return true
      else if edge ≠ parentEdge[u]
        return true
    return false
  for each s in nodes(graph)
    if s in parentEdge then continue
    parentEdge[s] ← null
    if DFS(s) then return true
  return false
```

## Complexity

Each node is entered once and each edge examined at most twice, so a full search is O(V + E). The search may exit early on a closing edge, but the bound stays O(V + E) for best, average and worst because an acyclic graph forces the whole traversal. Space is O(V) for the parent-edge map and the recursion stack.

## When to use

- Verifying that a graph is a forest or a tree.
- Checking links for redundancy before building a spanning tree.
- Use union-find when edges arrive one at a time.
- For directed graphs use the gray-node method instead.

## Pitfalls

- Comparing parent nodes rather than edges misses parallel-edge cycles.
- Forgetting to seed `parentEdge[s]` makes each root look unvisited.
- A self-loop differs from the entry edge and is correctly reported.
- One start misses cycles in other components.
