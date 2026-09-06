# 2-3-4 tree (insert and split)

## Intuition

A 2-3-4 tree is a 2-3 tree with one more seat per node: a node holds one, two or three keys and has one more child than keys. Every leaf is at the same depth.

The extra seat matters because most inserts now end quietly: a key descends to a leaf and goes in, and if the leaf holds three keys or fewer nothing else happens. Only a fourth forces a split: the node breaks into a pair, and its middle key rises to the parent, which gains a key and a child in exchange. That parent may be full itself, so the split can repeat upwards. The tree gains a level only when the rise reaches a root that was already full; the new root then sits above both halves, so every leaf drops together and depths stay equal.

On the canvas each circle is one key; the keys of a node share a coloured spine, and a promoted key leaves that spine for the level above.

## Pseudocode

```text
procedure INSERT(tree, key)
  node = tree.root; path = empty stack
  while node is not a leaf
    push node onto path
    node = the child whose range contains key
  insert key into node.keys, in sorted order
  while node.keys has 4 entries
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

- With at least two children per node, n keys fit in log2(n + 1) levels at most, so a search reads O(log n) nodes; four children make it shorter.
- One split per level at most, each constant work, so insertion is O(log n) at worst.
- Storage is O(n), plus O(log n) for the ancestor stack.

## When to use

- As the structure a red-black tree encodes: a 3-node is a black node with one red child, a 4-node with two.
- When a wider node is cheap and fewer splits repay the extra comparisons inside one.

## Pitfalls

- Splitting off the median, which can leave one half with no keys.
- Confusing this with top-down insertion, which splits every full node on the way down. Both are correct; they build different trees.
- Reading a split as growth. Height moves only at the root.
