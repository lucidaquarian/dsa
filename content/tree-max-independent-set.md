# Maximum independent set on a tree

## Intuition

Choose as many nodes as possible with no edge between any two of them. On a general graph this is NP-hard. On a tree it takes one pass, and the reason is worth stating precisely: a node's decision can only collide with its neighbours, and once the tree is rooted, its only unsettled neighbours are its children.

So each node answers two questions about its own subtree, not one. **Take** is the largest independent set in the subtree that uses this node; **skip** is the largest that does not. Taking a node bars all of its children, so take is 1 plus the *skip* of each child. Skipping it frees each child to do whatever is better for itself, so skip is the sum of max(take, skip) over the children.

Keeping both numbers is the whole trick. A single "best for this subtree" figure would be useless to the parent, which needs to know what the subtree can do *given* that its own root is excluded — a different number.

The values alone do not name the set. A second pass walks down from the root: if a node is allowed and its take beats its skip, it goes in and bars its children; otherwise it is left out and its children stay free.

## Pseudocode

```text
for v in post-order(root)
  take[v] ← 1 + Σ skip[c]                for c a child of v
  skip[v] ← Σ max(take[c], skip[c])      for c a child of v
answer ← max(take[root], skip[root])

walk(v, allowed)
  use ← allowed and take[v] > skip[v]
  if use: add v
  for c a child of v: walk(c, not use)
```

## Complexity

O(*V*) time and O(*V*) space: each node is settled once and read once by its parent, and the descent visits each node once more. Against 2^*V* subsets for the brute force.

## When to use

Any "pick nodes, but not two that touch" problem on a tree, weighted or not — the recurrence is unchanged if 1 becomes w(v). Also the template for tree DP generally: two states per node, combined over the children.

## Pitfalls

Reading a child's value before it is settled, which is what the post-order is for. Reporting max(take, skip) but reconstructing with take. And forgetting that ties may be broken either way — the size is unique, the set is not.
