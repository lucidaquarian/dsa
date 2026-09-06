# 2-3 tree (insert and split)

## Intuition

A binary search tree grows downward, so an unlucky arrival order leaves a chain. A 2-3 tree refuses to grow that way: every node holds one key with two children, or two keys with three, and every leaf sits at the same depth.

A key always lands in a leaf. If that leaf already held two keys it now holds three, one too many, so it splits: the outer keys become two nodes and the middle key rises into the parent. The parent gains a key and a child, and may be over the limit itself, so the split repeats a level up. When the push reaches a full root, the middle key becomes a new root above both halves: the only moment that adds a level, and it lifts every leaf at once, which is why the depths stay equal.

On the canvas each circle is one key, and the keys of one node share a coloured spine.

## Pseudocode

```text
procedure INSERT(tree, key)
  node = tree.root; path = empty stack
  while node is not a leaf
    push node onto path
    node = the child whose range contains key
  insert key into node.keys, in sorted order
  while node.keys has 3 entries
    median = node.keys[1]
    right = new node from what follows the median
    node keeps what precedes it
    if path is empty then
      tree.root = new node: median over node and right
      return
    parent = pop path
    put median in parent.keys, right in parent.children
    node = parent
```

## Complexity

- Every leaf is at one depth and every node has at least two children, so n keys fit in log2(n + 1) levels at most: a search descends O(log n) nodes.
- A split is constant work, at most one per level, so insertion is O(log n) in the worst case too.
- Storage is O(n), plus O(log n) for the ancestor stack.

## When to use

- Teaching balance: the smallest tree whose balancing act is a split, not a rotation.
- As the model behind a red-black tree, whose nodes are 2-nodes and 3-nodes.
- Prefer a B-tree of larger order when a node is a disk or cache block.

## Pitfalls

- Adding a key to an internal node. Keys enter leaves only, and rise by promotion.
- Splitting anywhere but the median, which leaves one half empty.
- Expecting an ordinary split to change the height. Only a root split does.
