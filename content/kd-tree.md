# K-d tree (2D points)

## Intuition

A binary search tree cuts a line in two at each step. A k-d tree does the same to a plane, alternating which coordinate it cuts by: x at the root, y at its children, x again below that.

To build one, sort the points of a region by the level's axis, take the median, and let the line through that point be the split. Everything left of it goes in one subtree, everything right of it in the other, and the two halves are built the same way one level down. A node is therefore not a dot on the map — it is a cut across it, and the region a node owns shrinks as you descend.

That is what makes queries cheap. To find the point nearest q, walk down to the leaf whose region contains q, measuring as you go; that gives a good candidate quickly. Coming back up, each node asks one question: is its splitting line closer to q than the best point found so far? If not, nothing across that line can win, and the whole subtree over there is dropped unmeasured.

## Pseudocode

```text
build(points, depth):
  axis ← depth even ? x : y
  m ← median of points by axis
  node ← { point: m, axis, left: build(smaller, depth+1), right: build(larger, depth+1) }

nearest(node, q, best):
  if node is null: return best
  best ← closer(best, node.point)
  gap ← q[node.axis] − node.point[node.axis]
  best ← nearest(gap < 0 ? node.left : node.right, q, best)   -- q's own side first
  if gap² < best.distance²                                    -- can the far side win?
    best ← nearest(the other child, q, best)
  return best
```

## Complexity

Building costs O(*n* log *n*) with a linear-time median, and O(*n*) space. A nearest-neighbour query is O(log *n*) on well-spread points and O(*n*) in the worst case: pruning only works when the best-so-far is small compared with the region, which fails as dimensions grow.

## When to use

Low-dimensional nearest-neighbour and range search over a point set that changes little. Beyond ten dimensions almost nothing prunes and a linear scan wins.

## Pitfalls

Searching the far side first wastes the cutoff — the near side must go first, because its answer is what makes the pruning test strict. Comparing the gap against the distance rather than the squared distance mixes units. Insertions and deletions unbalance the tree, since the medians are fixed at build time.
