# BST search

## Intuition

Given a binary search tree, find the node holding a target key. Because every left subtree holds smaller keys and every right subtree holds keys that are larger or equal, a single comparison at any node tells which half of the remaining tree can still contain the target.

That is the whole method: start at the root, compare, and step left or right, discarding the other subtree entirely. The search ends either at a node whose key equals the target or at a null link, which proves the target is absent.

On the canvas the highlight follows one downward path. Each lit node is a comparison; the subtree on the side not taken fades out because it can never be visited. A miss finishes on an empty link below a leaf.

## Pseudocode

```text
procedure SEARCH(root, target)
  cur = root
  while cur is not null do
    if target == cur.value then return cur
    if target < cur.value then cur = cur.left
    else cur = cur.right
  return null
```

## Complexity

- Each iteration costs one comparison and descends one level, so the total is bounded by the depth at which the search stops.
- Best is O(1): the target sits at the root and the loop returns after a single comparison.
- Average is O(log n) for a tree built from randomly ordered keys, whose expected height is logarithmic.
- Worst is O(n): a degenerate tree shaped like a list forces the search to visit every node before finding or missing the target.
- Space is O(1); the loop keeps only the `cur` pointer and uses no recursion stack.

## When to use

- Membership and lookup in an ordered collection that also needs insertions and deletions.
- When the nearest key, floor or ceiling is needed along with exact matches; the same walk collects those.
- Prefer a balanced tree such as AVL when the tree shape cannot be trusted to stay shallow.
- Prefer a hash table for pure equality lookups where ordering is irrelevant.

## Pitfalls

- Search cost depends on height, not size: two trees with the same keys can differ hugely on the canvas.
- Duplicates are stored on the right in this implementation, so a search returns the first match on the path, not necessarily every occurrence.
- Comparing with the wrong ordering convention sends the walk down the wrong side and misses a present key.
- A null root must be handled; the loop condition covers it here, but a recursive version can dereference it.
