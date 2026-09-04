# SPFA (queue-based Bellman-Ford)

## Intuition

Bellman-Ford relaxes every edge in every round: V − 1 rounds of E edges. Almost all of it changes nothing, for an easily stated reason — an edge can only improve anything if the distance at its tail has moved since it was last tried. Most edges, most rounds, are re-checked against distances that have not changed.

SPFA keeps a queue of exactly those nodes and tries only their out-edges. A node joins when its distance drops and leaves when its turn comes; while it waits, a second improvement needs no second entry, since its out-edges are untried either way. That is what the "in queue" set is for, and leaving it out gives an algorithm still correct but doing far more work.

The answers are identical to Bellman-Ford's, and so is the worst case: graphs exist on which SPFA performs the full V·E relaxations. What changes is the behaviour on ordinary inputs, where the queue empties long before the rounds would have run out.

Negative cycles show up differently. Bellman-Ford makes an extra pass at the end and reports one if anything still relaxes. SPFA notices from the queue: if a node comes off it V times or more, its distance has improved more often than any acyclic path allows, so some cycle must keep lowering the total.

## Pseudocode

```text
procedure SPFA(graph, s)
  dist[s] ← 0 ; queue ← [s] ; inQueue ← {s}
  while queue not empty
    u ← queue.pop_front() ; inQueue.remove(u)
    if ++pops[u] ≥ |V| then return "negative cycle"
    for (v, w) in out(u)
      if dist[u] + w < dist[v]
        dist[v] ← dist[u] + w
        if v ∉ inQueue : queue.push_back(v) ; inQueue.add(v)
  return dist
```

## Complexity

O(V·E) worst case, as Bellman-Ford, and near O(E) on many practical graphs. O(V) extra space for the queue and membership set. Dijkstra is faster where it applies but needs non-negative weights.

## When to use

Graphs with negative weights where Bellman-Ford's full schedule is wasteful — most of them. It was popular in competitive programming until adversarial cases became well known, so treat its average behaviour as a convenience, not a guarantee.

## Pitfalls

Omitting the membership set leaves it correct but much slower — invisible in the answers, visible only in the counts. The queue holds nodes, not edges. And the average-case reputation is not a bound: on a graph built to defeat it, SPFA is exactly as slow as Bellman-Ford, so anything with a hard deadline wants the predictable version.
