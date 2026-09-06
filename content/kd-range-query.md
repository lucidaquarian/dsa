# K-d tree range query

## Intuition

Which points lie inside a given box? A scan tests all *n* of them and always will. A k-d tree answers the same question by asking about rectangles instead of points.

Every node of the tree owns a rectangle: the root owns the plane, and each split hands half of it to each child. Comparing that rectangle with the query window gives three answers rather than two.

If the node's rectangle does not meet the window at all, no point beneath it can be inside, so the whole subtree is dropped unread. If the node's rectangle lies entirely inside the window, every point beneath it is an answer, so the whole subtree is reported without testing a single coordinate. Only when the rectangle straddles the window's edge does the node have to be opened: test its own point, then ask the same three questions of both children.

The work is therefore spent on the boundary of the window and nowhere else. Points deep inside it and points far outside it are settled in bulk.

## Pseudocode

```text
report(node, w, out):
  if node is null: return
  if node.region does not meet w: return              -- drop the subtree
  if w covers node.region:                            -- take the subtree whole
    out += every point under node;  return
  if w contains node.point: out += node.point
  report(node.left, w, out)
  report(node.right, w, out)
```

## Complexity

The nodes that must be opened are exactly those whose rectangle crosses the window's boundary. In two dimensions a boundary line crosses O(√*n*) of the tree's regions, so a range query costs O(√*n* + *k*) for *k* reported points, and O(*n*) in the worst case when the window's edge slices through everything. Space is the tree's own O(*n*).

## When to use

Orthogonal range reporting and counting over static two- or three-dimensional data, especially when you also want nearest-neighbour queries from the same structure. A range tree answers boxes faster, at O(*n* log *n*) space; a k-d tree stays linear.

## Pitfalls

The "wholly inside" test is the one people leave out, and leaving it out costs nothing in correctness and everything in speed — the answers stay right while the query walks to every leaf. Regions must be carried down explicitly, or reconstructed from the splits; deriving them from the points alone gets the plane's edges wrong. Half-open versus closed window bounds have to match the split convention or points on a line are counted twice.
