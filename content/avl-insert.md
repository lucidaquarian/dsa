# AVL insert (with rotations)

## Intuition

A plain binary search tree can degenerate into a chain, which turns every operation into a linear scan. An AVL tree prevents that by insisting that at every node the heights of the two subtrees differ by at most one.

Insertion proceeds like ordinary BST insertion, descending recursively to a leaf. On the way back up each node recomputes its height and checks its balance factor. If it has tipped to 2 or -2, one of four local rotations restores the invariant: a single rotation when the new key went into the outer grandchild subtree, and a double rotation when it went into the inner one. Because the rotated subtree returns to its previous height, at most one rotation site is needed per insertion.

On the canvas watch the recursion unwind: heights update from the leaf upwards, and the first node that becomes unbalanced pivots its children into a new shape.

## Pseudocode

```text
procedure INSERT(node, value)
  if node is null then return new Node(value)
  if value < node.value then node.left = INSERT(node.left, value)
  else node.right = INSERT(node.right, value)
  update height of node
  balance = height(node.left) - height(node.right)
  if balance > 1 and value < node.left.value then return ROTATE_RIGHT(node)
  if balance < -1 and value > node.right.value then return ROTATE_LEFT(node)
  if balance > 1 then node.left = ROTATE_LEFT(node.left); return ROTATE_RIGHT(node)
  if balance < -1 then node.right = ROTATE_RIGHT(node.right); return ROTATE_LEFT(node)
  return node

procedure ROTATE_RIGHT(y)
  x = y.left; y.left = x.right; x.right = y
  update heights of y then x; return x
```

## Complexity

- The balance invariant bounds the height by roughly 1.44 log n, so the descent and the return trip both take O(log n) in every case; best, average and worst all match.
- Each level on the way up does constant work: a height update, a balance check and at most two rotations.
- Space is O(log n) because the recursion holds one frame per level of the path.

## When to use

- Ordered maps and sets where lookups dominate and a guaranteed shallow tree pays for the extra bookkeeping.
- Inputs that may arrive sorted, which would ruin an unbalanced BST.
- Reach for a red-black tree when insertions and deletions are frequent and slightly looser balance is acceptable.
- Reach for a hash table when ordering is not required.

## Pitfalls

- Updating heights in the wrong order after a rotation; the lower node must be recomputed before the upper.
- Choosing a single rotation for the inner case leaves the subtree unbalanced, which the canvas shows as a persistent lean.
- Comparing `value` against the child to pick the case fails silently if duplicates are routed inconsistently.
- Forgetting to return the new subtree root from each call, leaving the parent pointing at the old node.
