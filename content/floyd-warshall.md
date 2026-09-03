# Floyd-Warshall (all pairs)

## Intuition

Floyd-Warshall computes the shortest distance between every pair of vertices at once, working on a weight matrix in which missing edges are `Infinity` and the diagonal is `0`.

The idea is to grow the set of allowed intermediate vertices one at a time. After the outer loop has processed vertex `k`, `dist[i][j]` is the shortest path from `i` to `j` using only intermediates numbered up to `k`. Either the best such path avoids `k`, so the old value stands, or it passes through `k` and costs `dist[i][k] + dist[k][j]`. Taking the minimum is the whole update.

On the canvas, watch the matrix refresh once per value of `k`. Row `k` and column `k` stay fixed during that pass while every other cell is compared against their sum.

## Pseudocode

```text
procedure FLOYD-WARSHALL(n, w)
  dist <- copy of w
  for k <- 0 to n - 1
    for i <- 0 to n - 1
      for j <- 0 to n - 1
        if dist[i][k] + dist[k][j] < dist[i][j]
          dist[i][j] <- dist[i][k] + dist[k][j]
  return dist
```

## Complexity

- Three nested loops over `n` vertices perform `n³` constant-time comparisons, so time is `O(V³)` regardless of edge density or weights.
- There is no early exit or data-dependent branch, so best, average and worst are identical.
- The matrix holds `V²` entries, giving `O(V²)` space; in-place updates are safe because row and column `k` do not change during pass `k`.
- The bound ignores `E`, so it suits dense graphs and loses to repeated Dijkstra on sparse ones.

## When to use

- Dense graphs of a few hundred vertices where every pair of distances is needed.
- Negative edge weights without negative cycles, where Dijkstra is unavailable.
- Transitive closure, by swapping plus and min for boolean operations.
- For sparse graphs, Johnson's algorithm or `V` runs of Dijkstra are cheaper.

## Pitfalls

- Adding to a sentinel that is not a true infinity overflows; guard it explicitly.
- Moving `k` out of the outermost loop breaks the induction and yields wrong answers.
- Forgetting to zero the diagonal makes every vertex appear unreachable from itself.
- A negative diagonal entry after the run means a negative cycle, and other entries are then meaningless.
