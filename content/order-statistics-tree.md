# Order-statistics tree

## Intuition

A binary search tree finds a key quickly but cannot say where it comes in sorted
order without walking everything before it. Give every node one extra number — the
size of its own subtree — and both directions become descents.

To find the k-th smallest, stand at a node and look at `size(left)`. That is exactly
how many keys come before this node in sorted order. If `k` is one more than it, the
node is the answer. If `k` is smaller, recurse left with `k` unchanged: nothing was
skipped. Otherwise go right, discarding the left subtree and the node itself, so `k`
drops by `size(left) + 1`.

Rank is the same descent backwards: search for the key, and every time the walk turns
right add `size(left) + 1`, since the left subtree and that node are all smaller.

Keeping the sizes honest is the only new work: an insert recomputes `size` on the way
back up, over nodes it had already visited going down.

## Pseudocode

```
insert(node, key):
  if node is null: return Node(key, size = 1)
  if key < node.key: node.left  = insert(node.left, key)
  else:              node.right = insert(node.right, key)
  node.size = 1 + size(node.left) + size(node.right)
  return node

select(node, k):
  left = size(node.left)
  if k == left + 1: return node.key
  if k <= left:     return select(node.left, k)
  return select(node.right, k - left - 1)

rank(node, key):
  if node is null:    return 0
  if key < node.key:  return rank(node.left, key)
  if key == node.key: return size(node.left) + 1
  return size(node.left) + 1 + rank(node.right, key)
```

## Complexity

Select and rank each follow one root-to-leaf path, reading a stored number at every
step and never counting a subtree, so both cost the height of the tree. With
balancing that height is `log n`; without it, a sorted insertion order gives a spine
and every operation degrades to `O(n)`. Space is `O(n)`.

## When to use

Whenever ranks are wanted alongside ordinary lookups: leader boards, running medians,
counting inversions.

## Pitfalls

Forgetting to repair sizes on the way back up leaves a tree that still searches
correctly and silently answers select wrongly; deletions and rotations need the same
repair. Duplicate keys make rank ambiguous — store a count per node.
