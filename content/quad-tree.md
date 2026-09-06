# Quad tree (2D)

## Intuition

A quad tree divides space rather than data. Start with one square holding everything. When a second point arrives in a square that already holds one, split it into four equal quadrants and push both points into whichever quadrant contains them. If they land in the same one, split again.

The result adapts to the points without looking at them as a set: where they crowd, the squares become small; one big square covers empty plane. Unlike a k-d tree the cuts sit at the middle of a square, so the shape follows where the points are, not their median.

Queries work by rectangle. Compare the box with a node's square: if the two do not meet, the quadrant and everything under it is dropped untested; if the square lies inside the box, every point under it is an answer. Only squares straddling the box's edge are opened, their quadrants asked the same question. The three-dimensional version, with eight children, is an octree; nothing in the reasoning changes.

## Pseudocode

```text
insert(node, p):
  if node is a leaf:
    if node is empty: node.point ← p; return
    held ← node.point;  node.point ← null
    subdivide(node)                    -- four quadrants, a quarter of the area
    insert(quadrantFor(node, held), held)
    insert(quadrantFor(node, p), p);  return
  insert(quadrantFor(node, p), p)

inBox(node, w, out):
  if node.square misses w: return
  if w covers node.square: out += every point under node; return
  if node is a leaf: if node.point in w: out += node.point
  else for each child: inBox(child, w, out)
```

## Complexity

Insertion costs O(*d*), where the depth *d* is O(log(*s*/*g*)) for a plane of side *s* and a smallest gap *g* — not O(log *n*). Two points arbitrarily close force arbitrarily deep splits. A box query costs O(*d* + *k*) on well-spread points and O(*n*) at worst; space is O(*n* · *d*) in the bad case.

## When to use

Collision candidates, image and terrain subdivision, level-of-detail selection: wherever the queries are boxes over spatial data. On a handful of points a plain scan is faster; the structure earns its keep in the thousands.

## Pitfalls

Depth follows the spread of the coordinates, not the number of points, so near-duplicates blow the tree up unless a depth limit or a larger bucket capacity is imposed. A point on a dividing line must go to one quadrant by a fixed rule, or it is stored twice or lost. Empty quadrants still cost nodes: allocating all four eagerly wastes most of a sparse tree.
