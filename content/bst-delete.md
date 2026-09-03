# BST delete

## Intuition

Removing a key from a binary search tree must preserve the ordering of the remaining nodes. A leaf or a node with one child is easy: unlink it and splice its only child, if any, into its place.

A node with two children is awkward. The fix is to overwrite its value with its in-order successor, the smallest key in its right subtree, reached by stepping right once and then left as far as possible. That successor has no left child, so removing it is the easy case.

On the canvas the search path lights first. For a two-child node a second path dives to the leftmost node of the right subtree; watch the value copy upward and the successor's right child slide into the gap.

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
  replace parent's link to cur with child
  return root
```

## Complexity

- The search and the successor walk are single downward paths, so together they cost at most the height.
- Best is O(1): the key is at the root with fewer than two children and is unlinked immediately.
- Average is O(log n) on a tree grown from random insertions.
- Worst is O(n) when the tree has degenerated into a chain.
- Space is O(1): a few pointers and no recursion stack.

## When to use

- A dynamic ordered set where keys are removed as well as added.
- Workloads needing arbitrary removal, where a heap offers only the minimum.
- Use a balanced tree when many deletions may skew the shape.
- Lazy deletion is simpler when removals are rare.

## Pitfalls

- When `parent` is null the spliced child must be returned as the new root.
- Forgetting to update `parent` after switching to the successor detaches the wrong node.
- Deleting an absent key must leave the tree unchanged.
- Always taking the successor skews the tree leftwards over time.
