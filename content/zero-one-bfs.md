# 0-1 BFS

## Intuition

When every edge weighs either `0` or `1`, Dijkstra's priority queue is overkill. A zero-weight edge leads to a vertex at the same distance as the current one, and a one-weight edge to a vertex exactly one further. A double-ended queue can keep those two groups in order without any heap.

The one idea is where each relaxed vertex is inserted. A vertex reached by a `0` edge is pushed to the front, so it is processed before anything else at the current distance; a vertex reached by a `1` edge is pushed to the back, behind the current layer. The deque therefore always holds at most two consecutive distance values, front to back, which is exactly the invariant plain BFS relies on.

On the canvas, watch vertices jump the queue when a zero-weight edge is relaxed. The frontier still grows in layers, but each layer can be extended sideways for free before the next layer begins. Because a vertex may be relaxed more than once, the same vertex can appear in the deque twice with different distances; the smaller one is processed first and the later entry does no harm.

## Pseudocode

```text
procedure ZERO-ONE-BFS(graph, s)
  dist[s] <- 0
  deque <- [s]
  while deque not empty
    u <- pop-front(deque)
    for each edge (u -> v, weight)
      nd <- dist[u] + weight
      if nd < dist[v] (or dist[v] undefined)
        dist[v] <- nd
        if weight = 0 then push-front(deque, v)
        else push-back(deque, v)
  return dist
```

## Complexity

- Each edge is relaxed a bounded number of times and each relaxation costs constant time on a real deque, so the running time is `O(V + E)` in every case.
- There is no sorting or heap step, which is why the logarithmic factor of Dijkstra disappears.
- The distance map and the deque each hold `O(V)` live entries, giving `O(V)` space.

## When to use

- Grid puzzles where some moves are free and others cost one, such as mazes with portals or lane changes.
- Any graph whose weights are restricted to two values `0` and `c`, which reduces to this case.
- Reach for Dijkstra when weights are general non-negative numbers, and plain BFS when all weights are equal.
- Dial's algorithm generalises the idea to small integer weights using a bucket per distance.

## Pitfalls

- Using `shift` and `unshift` on a plain array costs `O(n)` per operation and quietly ruins the linear bound.
- Pushing a `0` edge to the back instead of the front breaks the ordering invariant and produces wrong distances.
- Skipping the `nd < dist[v]` test causes vertices to be re-queued endlessly on zero-weight cycles.
- The method does not extend to weights of `2` or more; those need Dial's buckets or a heap.
