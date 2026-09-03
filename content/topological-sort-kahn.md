# Topological sort (Kahn's)

## Intuition

A topological order lists the nodes of a directed acyclic graph so every edge points forward. Build systems, prerequisites and task schedulers all need one.

Kahn's algorithm rests on the fact that a node with no incoming edges can safely go first. It counts each node's in-degree, queues every node at zero, and repeatedly removes the front, appending it to the order and decrementing each successor. A successor reaching zero joins the queue. Nodes in a cycle never reach zero, so the order comes up short and an empty list is returned.

On the canvas, watch the in-degree counters tick down as nodes leave the queue. Nodes peel off in waves from the sources inward, and the final length check reveals whether a cycle blocked the rest.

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

Counting in-degrees scans every edge once, and each node is dequeued once with its outgoing edges processed once, so the total is O(V + E) for best, average and worst. A cycle empties the queue early, but only after the in-degree pass, already linear in E. Space is O(V) for the in-degree map, the queue and the output.

## When to use

- Ordering tasks by dependency when cycle detection is wanted for free.
- Graphs deep enough that recursive DFS would overflow.
- Level-by-level scheduling, since each queue wave can run in parallel.
- Use the DFS variant when finish times already exist from another pass.

## Pitfalls

- A short output is the cycle signal; never trust a partial order.
- Forgetting to initialise every node to zero misses sources.
- The order is not unique; ties are broken by queue order.
- The array `shift` shown is O(V) per call; a head index avoids it.
