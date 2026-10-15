# Union-find (disjoint set)

## Intuition

A disjoint-set structure tracks which elements share a group when groups are only ever merged, never split. It answers two questions quickly: are `a` and `b` in the same set, and how do two sets combine? Each set is a tree whose root is its representative.

Two ideas keep the trees shallow. Union by rank attaches the shorter tree under the taller one, so height grows only when equal-rank trees meet. Path compression rewires every node visited during a `find` straight to the root, so later queries on that branch are almost instant.

On the canvas, watch `find` walk up a chain of parents and then snap each node directly beneath the root, and watch `union` compare ranks before choosing which root becomes the child. A `union` returning `false` means the elements were already connected, which is the cycle test Kruskal relies on.

## Pseudocode

```text
procedure MAKE-SET(n)
  for x <- 0 to n - 1: parent[x] <- x; rank[x] <- 0

procedure FIND(x)
  if parent[x] != x
    parent[x] <- FIND(parent[x])      (path compression)
  return parent[x]

procedure UNION(a, b)
  ra <- FIND(a); rb <- FIND(b)
  if ra = rb then return false
  if rank[ra] < rank[rb] then swap ra, rb
  parent[rb] <- ra
  if rank[ra] = rank[rb] then rank[ra] <- rank[ra] + 1
  return true
```

## Complexity

- Best case is `O(1)`: a `find` on a root, or on a node already compressed to the root, stops immediately.
- Union by rank bounds tree height by `log n`, so a single operation is at worst `O(log n)`.
- Union by rank and path compression together — what the listing above runs — average `O(α(n))` per operation over a long sequence, the inverse Ackermann function, below 5 for any practical `n`. Neither alone reaches it: compression without ranking averages `O(log n)`.
- Space is `O(n)` for the `parent` and `rank` arrays.

## When to use

- Kruskal's and Borůvka's MST algorithms, to test whether an edge joins two components.
- Dynamic connectivity with additions only: network links, percolation, image segmentation.
- If edges can also be removed, reach for link-cut trees or an offline approach instead.

## Pitfalls

- Skipping rank or size heuristics allows a chain of length `n` and linear-time `find`.
- Without union by rank a chain of length n makes recursive compression overflow the stack; with rank the depth stays below log₂ n, so the recursion here is safe.
- Ignoring the return value of `union` discards the cycle signal.
