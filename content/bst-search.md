# BST search

## Intuition

Given a binary search tree, find the node holding a target key. Because every left subtree holds smaller keys and every right subtree holds larger or equal keys, one comparison at any node tells which side can still contain the target.

That is the whole method: start at the root, compare, step left or right, and discard the other subtree entirely. The search ends at a node equal to the target or at a null link, which proves the target is absent.

On the canvas the highlight follows one downward path. Each lit node is a comparison, and the subtree on the side not taken is never visited. A miss finishes on an empty link below a leaf.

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

- Each iteration costs one comparison and descends one level, so the total is the depth at which the search stops.
- Best is O(1): the target is at the root and the loop returns after one comparison.
- Average is O(log n) for a tree built from randomly ordered keys, whose expected height is logarithmic.
- Worst is O(n): a list-shaped tree forces the search through every node.
- Space is O(1); only the `cur` pointer is kept and there is no recursion.

## When to use

- Lookup in an ordered collection that also needs insertions and deletions.
- When floor, ceiling or nearest key is wanted alongside exact matches; the same walk finds them.
- Prefer an AVL tree when the shape cannot be trusted to stay shallow.
- Prefer a hash table for pure equality lookups.

## Pitfalls

- Cost depends on height, not size: two trees with the same keys can differ hugely on the canvas.
- Duplicates sit on the right, so the search returns the first match on the path, not every occurrence.
- Using the wrong ordering convention sends the walk down the wrong side and misses a present key.
- A null root must be handled; a recursive version can dereference it.
