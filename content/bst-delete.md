# BST delete

## Intuition

Removing a key from a binary search tree must keep the ordering of every remaining node. Removing a leaf or a node with one child is easy: unlink it and splice its only child, if any, into its place.

The awkward case is a node with two children. The idea is to replace its value with its in-order successor, the smallest key in its right subtree, found by stepping right once and then left as far as possible. That successor has no left child, so deleting it falls back into the easy case.

On the canvas the search path lights first, then, for a two-child node, a second path dives down the right subtree to the leftmost node. Watch the value copy upward and the successor's right child slide into the gap.

## Pseudocode

```text
procedure REMOVE(root, value)
  parent = null; cur = root
  while cur is not null and cur.value != value do
    parent = cur
    cur = (value < cur.value) ? cur.left : cur.right
  if cur is null then return root
  if cur has two children then
    succParent = cur; succ = cur.right
    while succ.left is not null do succParent = succ; succ = succ.left
    cur.value = succ.value
    parent = succParent; cur = succ
  child = cur.left if present else cur.right
  if parent is null then return child
  replace the link from parent to cur with child
  return root
```

## Complexity

- The search phase and the successor walk are both single downward paths, so together they cost at most the height of the tree.
- Best is O(1): the key is at the root with fewer than two children, and it is unlinked immediately.
- Average is O(log n) on a tree grown from random insertions, whose height is logarithmic.
- Worst is O(n) when the tree has degenerated into a chain and the search must walk the whole length.
- Space is O(1): the loops keep a handful of pointers and no recursion stack.

## When to use

- Maintaining a dynamic ordered set where keys are removed as well as added.
- Priority-style workloads that need arbitrary removal, not just the minimum, where a heap would struggle.
- Use a balanced tree when many deletions may unbalance the shape and degrade later operations.
- Lazy deletion, marking nodes as removed, can be simpler when removals are rare.

## Pitfalls

- Missing the root case: when `parent` is null the returned tree must be the spliced child, not the old root.
- Forgetting to update `parent` after switching to the successor, which detaches the wrong node.
- Deleting an absent key must leave the tree unchanged; the visualiser shows the search finishing on a null link.
- Repeated successor-based deletion tends to shrink right subtrees and skew the tree leftwards over time.
