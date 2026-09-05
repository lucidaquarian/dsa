# Splay tree (splaying on access)

## Intuition

A splay tree carries no balance information. Every access instead ends by rotating the node it touched all the way to the root, and the shape of those rotations matters.

A zig, when the node is a child of the root: one rotation. A zig-zig, when the node and its parent lean the same way: rotate the grandparent first, then the parent. A zig-zag, when the path bends: rotate the parent, then the grandparent. Zig-zig is the step that pays for itself: it folds the path it climbs, halving the depth of everything along it. Rotating only the parent each time would still put the key on top, but drag the same chain along underneath.

So the first search for a deep key is slow and the next is free: the key is the root now, and its old neighbours are near the top too.

## Pseudocode

```text
ACCESS(root, key)
  walk down as in a plain search tree, keeping the last node seen
  SPLAY(the node holding key, or that last node if key is absent)

SPLAY(x)
  while x has a parent p
    p is the root: rotate p so that x rises           (zig)
    x and p on the same side: rotate the grandparent, then p   (zig-zig)
    otherwise: rotate p, then the grandparent          (zig-zag)
```

## Complexity

- A single access can cost O(n): the deepest key of a chain is n levels down.
- Charge each access against the potential Φ, the sum of log₂(subtree size) over all nodes. A zig-zig lifts the node two levels while shrinking its parent's and grandparent's ranks by enough to pay for both rotations, leaving about 3(rank of root − rank of x) + 1: O(log n) amortised per access, which is how the bound survives that worst case.
- Space is O(1) per node: nothing to store, nothing to update.

## When to use

- Skewed or repeating access patterns: a working set of m keys stays near the root, at about log m per access.
- Code written by hand: no cases to get wrong, and split and join fall out of it.
- Avoid it when one slow operation is unacceptable, or when reads must not write.

## Pitfalls

- A read restructures the tree, so concurrent readers need locking and iterators are invalidated.
- Replacing a zig-zig with two zigs still lifts the key to the root, so a test that only checks the root passes while the bound is gone.
