# Range tree (2D)

## Intuition

A sorted array answers "which values lie between a and b?" with one binary search and a walk. A range tree does that twice, once per coordinate.

The first layer is a balanced binary tree over the points sorted by x, points at the leaves. Every node covers a run of x, so the query's x range decomposes into the maximal subtrees whose whole x span fits inside it. These are the canonical nodes: at most two per level, so O(log *n*) of them, and together they hold exactly the points with the right x — the x half of the question is settled for all of them at once.

The second layer answers y. Each node also stores its own points sorted by y, merged from its children's lists. For each canonical node a binary search finds where the window's lower y would go, and points are reported from there upwards until one exceeds the upper y. Nothing below the window is read, and reading stops above it.

Storing every point once per level is what costs O(*n* log *n*) space: the price of turning one two-dimensional question into two one-dimensional ones.

## Pseudocode

```text
build(byX):
  if one point: return a leaf
  left ← build(first half);  right ← build(second half)
  return { split: last x on the left, left, right, byY: merge(left.byY, right.byY) }

query(node, w, out):
  if node's x range misses w: return
  if w covers node's x range:                  -- a canonical node
    i ← lowerBound(node.byY, w.y0)
    while i < |node.byY| and node.byY[i].y ≤ w.y1: out += node.byY[i++]
    return
  query(node.left, w, out);  query(node.right, w, out)
```

## Complexity

Finding the canonical nodes walks two root-to-leaf paths, O(log *n*). Each of them then costs a binary search plus one step per point reported: O(log² *n* + *k*). Building costs O(*n* log *n*) in time and the same in space. Fractional cascading replaces all but the first binary search with a pointer hop, giving O(log *n* + *k*).

## When to use

Repeated orthogonal range reporting on a static set, when query time matters more than memory. A k-d tree uses O(*n*) space and answers in O(√*n* + *k*).

## Pitfalls

The space cost surprises people: a million points become twenty million list entries. Rebuilding the y lists by sorting rather than merging turns construction into O(*n* log² *n*). And the decomposition must stop at the first fully covered node — descending past it returns the right points and destroys the bound.
