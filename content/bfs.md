# Breadth-first search

## Intuition

Breadth-first search finds how many edges it takes to reach each node from a start in an unweighted graph. Because every edge costs the same, the first time a node is reached is also the cheapest.

A queue drives it. The start enters at distance 0; each node leaves in arrival order, and every unseen neighbour is recorded at one more than the current distance and pushed to the back. The graph is swept level by level.

On the canvas, watch the frontier grow as rings around the start. Every node at distance 1 settles before any at distance 2 is coloured, and each node is claimed once.

## Pseudocode

```text
procedure BFS(graph, start)
  dist ← {start: 0}
  queue ← [start]
  while queue is not empty
    u ← dequeue(queue)
    for each v in neighbours(u)
      if v in dist then continue
      dist[v] ← dist[u] + 1
      enqueue(queue, v)
  return dist
```

## Complexity

Each reachable node enters the queue once, because `dist` is checked before pushing, and each edge is examined once from its tail, so time is O(V + E). No input lets the sweep stop early, so best, average and worst are all O(V + E). Space is O(V) for the distance map and a queue holding at most two adjacent levels.

## When to use

- Shortest paths by edge count in unweighted graphs, or any level structure.
- Everything within `k` hops of a node, or plain reachability.
- Use Dijkstra for weighted edges; the queue ignores weights.
- Use DFS when path structure matters more than distance.

## Pitfalls

- Marking a node on dequeue instead of first sight lets it be queued repeatedly.
- The array `shift` shown is O(V) per call; use a head index in practice.
- Unreachable nodes never appear in `dist`; check membership before reading.
- Directed edges are followed one way only.
