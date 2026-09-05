# Red-black tree (insert and delete)

## Intuition

A red-black tree keeps its shape honest with a colour rather than a height. Four rules: the root is black, empty slots count as black, no red node has a red child, and every path from a node to an empty slot passes the same number of black nodes.

A new key arrives red, which adds nothing to a path's black count, so the only rule it can break is red-red against its parent. A red uncle is repaired by recolouring, which pushes the question two levels up; a black uncle is repaired by rotation, and ends there.

Deletion is harder: unlinking a black node leaves a path one black short, and four cases move that debt until a sibling can pay it.

## Pseudocode

```text
INSERT(key)
  attach key as a red leaf
  while the parent is red
    red uncle: recolour parent, uncle, grandparent; go on from grandparent
    black uncle: straighten an inner grandchild, recolour, rotate grandparent
  colour the root black

DELETE(key)
  with two children, copy in the successor's key and unlink the successor
  splice the node out; if it was black, FIX the slot it left

FIX(x), where x is one black short, with parent p and sibling w
  1 w red: recolour w and p, rotate p, refresh w
  2 w's children black: colour w red, repeat from p
  3 outer nephew black: recolour inner nephew and w, rotate w
  4 outer nephew red: recolour w, p, nephew, rotate p, done
```

## Complexity

- No red-red pair, plus equal black counts, makes the longest path at most twice the shortest: height stays under 2·log₂(n+1), so search is O(log n).
- The insert repair either ends within two rotations or climbs two levels; the delete repair climbs one level per case-2 step and every other case ends within three rotations. Both are O(log n) with constant work per step.
- Space is O(1) beyond the tree with parent links, O(log n) for a recursive descent.

## When to use

- Ordered maps and sets, especially with insertion and deletion as frequent as lookup.
- Prefer AVL when lookups dominate, and a hash table when order is not needed.

## Pitfalls

- With two children the successor's node is the one that leaves, so it is the successor's colour that decides whether a repair is needed.
- The sibling in a delete repair is never empty; nothing there means an earlier case updated the wrong link.
