# Rope (string as a tree)

## Intuition

A flat string is one block: indexing is free and every edit expensive, since inserting into a million-character buffer copies half of it. A rope stores the string in pieces at the leaves of a binary tree, and lets the tree do the rearranging.

Each internal node carries one number — its **weight**, the characters in its left subtree. That is enough to find a position: below the weight, go left; otherwise subtract it and go right. The leaves read left to right spell the string; no node holds it whole.

Two operations pay for it. **Concatenation** is one new node pointing at the two ropes joined: constant time, not a character copied. **Splitting** walks down to the leaf the cut falls inside and cuts it in two — the only copying, the size of a piece rather than of the string — then rebuilds one node per level on the way up, carrying whole subtrees untouched.

So an insertion, deletion or rotation is a split and a couple of concatenations: work proportional to the height, not the length of the text. Indexing, once O(1), is now a walk.

## Pseudocode

```text
CONCAT(a, b)
  if either is empty return the other
  return node(left: a, right: b, weight: size(a))

CHARAT(node, i)
  while node is not a leaf
    if i < node.weight then node ← node.left
    else i ← i − node.weight; node ← node.right
  return node.text[i]      // one leaf read, no other

SPLIT(node, i)
  if node is a leaf
    if i = 0 or i = size(node) return it whole
    return (leaf(text[0..i]), leaf(text[i..]))
  if i ≤ node.weight
    (a, b) ← SPLIT(node.left, i)
    return (a, CONCAT(b, node.right))
  (a, b) ← SPLIT(node.right, i − node.weight)
  return (CONCAT(node.left, a), b)
```

## Complexity

Concatenation is O(1). Indexing and splitting are O(h): O(log n) while the tree stays balanced, O(n) if it does not — appending one piece at a time degenerates into a list, so implementations rebalance. A split copies at most one leaf's characters, whatever the string's length.

## When to use

Text editors and buffers, where edits land anywhere in a long document; building long strings from many fragments; persistent strings, sharing untouched subtrees.

## Pitfalls

Weights count the left subtree only, not the whole node; getting that wrong yields a structure that indexes plausibly and wrongly. Leaves that are too small give all the overhead and no benefit. Without rebalancing the logarithm disappears.
