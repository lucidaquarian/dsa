# Persistent segment tree

## Intuition

A persistent structure keeps every version it has ever had. Update it and you get a new version;
the old one is still there and still answers the same questions it always did.

Copying the whole tree per update costs n per version, which is hopeless. But a point update to a
segment tree changes only the nodes on one root-to-leaf path — log n of them. Every other subtree
is *identical* to what it was, so the new version can simply point at the old one's nodes. Nothing
is mutated, so nothing the old version relies on can move under it.

The result is a stack of roots. Version k's root is the entry point to a tree that is mostly the
previous tree, with one new spine of log n nodes grafted on. After k updates the structure holds
n + k log n nodes rather than k n, and any version is queried by starting at its own root and
walking down exactly as if it were the only tree there.

## Pseudocode

```
update(node, lo, hi, at, value):
  if lo == hi: return new leaf holding value
  mid = (lo + hi) / 2
  left  = at <= mid ? update(node.left, lo, mid, at, value)  : node.left
  right = at >  mid ? update(node.right, mid+1, hi, at, value) : node.right
  return new node(left.sum + right.sum, left, right)
```

## Complexity

One update allocates the log n nodes on one path and reuses everything else, so it is O(log n) time
and O(log n) extra space. A query is an ordinary segment-tree descent from the chosen root, O(log
n). Total space after k updates is O(n + k log n) against the O(kn) of copying.

## When to use

Answering questions about the past — "what was the sum of this range before the third update" — and
the standard trick for offline range problems: build a version per prefix of the array, then a
question about a range becomes the difference between two versions.

## Pitfalls

Mutating a shared node, which silently rewrites history for every version pointing at it. Keeping
only the last root, which throws away the persistence the extra nodes were paid for. And the space
does grow: k updates cost k log n nodes, so a structure updated forever needs its old roots
dropped.
