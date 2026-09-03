# Topological sort (Kahn's)

## Intuition

A topological order lists the nodes of a directed acyclic graph so every edge points forward.

Kahn's algorithm rests on the fact that a node with no incoming edges can safely go first. It counts in-degrees, queues every node at zero, and repeatedly removes the front, appending it to the order and decrementing each successor. A successor reaching zero joins the queue. Nodes in a cycle never reach zero, so the order comes up short and an empty list is returned instead.

On the canvas, watch in-degree counters tick down as nodes peel off in waves from the sources inward.

## Pseudocode

```text
procedure KAHN(graph)
  indeg[u] ← 0 for each node u
  for each edge (u, v): indeg[v] ← indeg[v] + 1
  queue ← all nodes u with indeg[u] = 0
  order ← []
  while queue is not empty
    u ← dequeue(queue)
    append u to order
    for each v in neighbours(u)
      indeg[v] ← indeg[v] - 1
      if indeg[v] = 0 then enqueue(queue, v)
  if length(order) = number of nodes then return order
  else return []
```

## Complexity

Counting in-degrees scans every edge once, and each node is dequeued once with its outgoing edges processed once, so the total is O(V + E) for best, average and worst. Space is O(V) for the in-degree map, the queue and the output.

## When to use

- Ordering tasks by dependency with cycle detection for free.
- Graphs deep enough that recursive DFS would overflow.
- Level-by-level scheduling; each queue wave can run in parallel.
- Use the DFS variant when finish times already exist.

## Pitfalls

- A short output is the cycle signal; never trust a partial order.
- Forgetting to initialise every node to zero misses sources.
- The order is not unique; ties are broken by queue order.
- The array `shift` shown is O(V) per call; use a head index.
