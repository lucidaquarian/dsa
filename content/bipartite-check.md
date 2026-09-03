# Bipartite check (2-colouring)

## Intuition

A graph is bipartite when its nodes split into two sides so that every edge crosses between them. Matching problems and odd-cycle detection begin with this question.

Breadth-first search decides it greedily. Each unvisited node is placed on side 0, its neighbours are forced onto side 1, theirs onto side 0, and so on. There is never a real choice: once a component's first node picks a side, every other node's side follows from its distance parity. An edge joining two nodes on the same side reveals an odd cycle.

On the canvas, watch the two colours alternate outward in levels. Every node in one level shares a colour, and the check fails the moment an edge joins two nodes of the same colour.

## Pseudocode

```text
procedure IS-BIPARTITE(graph)
  side ← {}
  for each s in nodes(graph)
    if s in side then continue
    side[s] ← 0
    queue ← [s]
    while queue is not empty
      u ← dequeue(queue)
      for each v in neighbours(u)
        if v not in side
          side[v] ← 1 - side[u]
          enqueue(queue, v)
        else if side[v] = side[u]
          return false
  return true
```

## Complexity

Each node is assigned a side once and each edge is checked from both ends, so a full pass is O(V + E). A conflicting edge can end the search early, but the bound is O(V + E) for best, average and worst because a bipartite graph forces every edge to be examined before the answer is known. Space is O(V) for the side map and the queue.

## When to use

- Checking for a two-way partition before running bipartite matching.
- Detecting odd cycles, the only obstacle to bipartiteness.
- Scheduling or colouring problems where two classes suffice.
- Use general graph colouring when more than two colours are needed.

## Pitfalls

- Colouring one component leaves others unchecked; the outer loop is essential.
- Checking a neighbour's side only when unvisited misses conflicts entirely.
- Self-loops fail immediately, since a node cannot oppose itself.
- The array `shift` shown is O(V) per call; use a head index on large graphs.
