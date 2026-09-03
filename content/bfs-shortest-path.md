# Shortest path (unweighted, BFS)

## Intuition

In a graph where every edge costs the same, the shortest path from `s` to `t` is simply the one with the fewest edges. Breadth-first search discovers vertices in order of their distance from `s`, so the first time `t` is dequeued, the route recorded to it is already optimal.

The one idea is the queue plus a `parent` map. The queue guarantees that all vertices at distance `d` are processed before any at distance `d + 1`; the `parent` map both marks a vertex as seen and remembers which vertex reached it first. That single map is enough to rebuild the path afterwards by walking back from `t` to `s`.

On the canvas, watch the frontier expand as concentric rings from the source. The search halts as soon as `t` leaves the queue, then the highlighted path is traced backwards through the parent pointers. If `t` is never reached, the reconstruction ends somewhere other than `s` and an empty path is returned.

## Pseudocode

```text
procedure SHORTEST-PATH(graph, s, t)
  parent[s] <- none
  queue <- [s]
  while queue not empty
    u <- dequeue(queue)
    if u = t then break
    for each v in neighbours(u)
      if v already in parent then continue
      parent[v] <- u
      enqueue(queue, v)
  path <- []
  x <- t
  while x is defined
    prepend x to path
    x <- parent[x]
  return path if path starts at s, else []
```

## Complexity

- Every vertex enters the queue at most once and each adjacency list is scanned once, giving `O(V + E)` for best, average and worst cases; the early break on reaching `t` can only shorten the work, never change the bound.
- The `parent` map and the queue each hold at most `V` entries, so space is `O(V)`.
- Path reconstruction walks at most `V` parent pointers, which is absorbed by the same bound.

## When to use

- Unweighted graphs, or graphs where every edge has the same cost, including grid mazes and state-space puzzles.
- When only the hop count matters, such as degrees of separation or minimum number of moves.
- Reach for Dijkstra when edges have differing non-negative weights, and 0-1 BFS when weights are only `0` and `1`.
- For a single known target, bidirectional BFS explores far less of a large graph.

## Pitfalls

- Marking a vertex when it is dequeued instead of when it is enqueued lets duplicates flood the queue.
- Forgetting to seed `parent[s]` makes the reconstruction loop overshoot or spin forever.
- Using `shift()` on a plain array is `O(n)` per call; a real deque or head index keeps the linear bound.
- If `t` is unreachable, the reconstructed path will not start at `s`; that final check is what turns garbage into an empty result.
