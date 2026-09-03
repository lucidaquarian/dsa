# AVL insert (with rotations)

## Intuition

A plain binary search tree can degenerate into a chain. An AVL tree prevents that by insisting that at every node the heights of the two subtrees differ by at most one.

Insertion descends recursively as usual. As the recursion unwinds, each node recomputes its height and balance factor. If it has tipped to 2 or -2, one of four local rotations restores the invariant: a single rotation when the new key went into the outer grandchild, a double rotation when it went into the inner one. The rotated subtree regains its old height, so at most one site is fixed per insertion.

On the canvas watch heights update from the leaf upwards, then the first unbalanced node pivot its children into a new shape.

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

- The invariant bounds the height by about 1.44 log n, so descent and return are both O(log n) in every case; best, average and worst coincide.
- Each level on the way up does constant work: a height update, a balance check, at most two rotations.
- Space is O(log n) for the recursion, one frame per level.

## When to use

- Ordered maps and sets where lookups dominate and guaranteed shallowness repays the bookkeeping.
- Inputs that may arrive sorted, which would ruin an unbalanced BST.
- Use a red-black tree when updates are frequent and looser balance is acceptable.
- Use a hash table when ordering is not required.

## Pitfalls

- Updating heights in the wrong order after a rotation; the lower node must be recomputed first.
- Using a single rotation for the inner case leaves a persistent lean visible on the canvas.
- Routing duplicates inconsistently breaks the case selection.
- Forgetting to return the new subtree root leaves the parent pointing at the old node.
