# 0-1 BFS

## Intuition

When every edge weighs `0` or `1`, a priority queue is unnecessary. A zero-weight edge leads to a vertex at the same distance as the current one, and a one-weight edge to a vertex exactly one further, so a double-ended queue can keep both groups in order.

The trick is where each relaxed vertex is inserted. A vertex reached by a `0` edge goes to the front, ahead of everything at the current distance; one reached by a `1` edge goes to the back, behind the current layer. The order follows the distance each vertex was queued with, so the deque spans at most two consecutive distances, front to back — the invariant plain BFS relies on. Improving a vertex still in the deque queues it again at the front, leaving a stale entry behind that relaxes nothing when popped.

On the canvas, watch vertices jump the queue when a zero-weight edge is relaxed. The frontier still grows in layers, but each layer extends sideways for free before the next begins.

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

- Each edge is relaxed a bounded number of times and each relaxation is constant time on a real deque, so the running time is `O(V + E)` in every case.
- No sorting or heap step exists, which is why Dijkstra's logarithmic factor disappears.
- The distance map and deque hold `O(V)` live entries, so space is `O(V)`.

## When to use

- Grid puzzles where some moves are free and others cost one: portals, lane changes.
- Any graph whose weights take only two values `0` and `c`.
- Use Dijkstra for general non-negative weights, plain BFS when all weights are equal, and Dial's buckets for small integer weights.

## Pitfalls

- `shift` and `unshift` on a plain array cost linear time per call and quietly ruin the bound.
- Pushing a `0` edge to the back instead of the front breaks the ordering invariant.
- Dropping the `nd < dist[v]` test re-queues vertices endlessly on zero-weight cycles.
- A third distinct weight breaks that invariant, and the `O(V + E)` bound with it; `0` and `c` are fine — divide through by `c`.
