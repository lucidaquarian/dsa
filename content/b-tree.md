# B-tree (insert, split and range scan)

## Intuition

A B-tree of order m is the general case: a node holds up to m − 1 keys and has one more child than keys, every node except the root holds at least ⌈m/2⌉ − 1 keys, and every leaf is at the same depth.

The order is chosen so one node fills one disk or cache block. Reading a node is the expensive step, so each read should decide as much as possible: a node with 100 keys narrows the search 101 ways at once.

Insertion still lands in a leaf. When a node reaches m keys it splits at its median: the halves keep ⌈m/2⌉ − 1 keys each, which is exactly the minimum, and the median rises to the parent. The tree gains a level only when that rise reaches a full root, which is why every leaf stays at one depth.

A range scan has to read internal nodes too, because a B-tree keeps real keys at every level. The walk descends, reads, and climbs back up between subtrees — the cost a B+ tree removes.

## Pseudocode

```text
procedure INSERT(tree, key)
  descend to a leaf, recording the path
  insert key into the leaf, in sorted order
  while the node holds m keys
    median = node.keys[(m - 1) / 2]
    right = new node from what follows the median
    node keeps what precedes it
    if the path is empty then
      tree.root = new node: median over node and right
      return
    parent = pop the path
    put median in parent.keys, right in parent.children
    node = parent
```

## Complexity

- Every node but the root has at least ⌈m/2⌉ children, so the height is at most log⌈m/2⌉(n): a search reads O(log n) nodes, and only about log_m(n) for large m.
- A split is O(m), at most one per level, so an insert costs O(m log n) comparisons but still O(log n) block reads.
- Storage is O(n); a node is at least half full, so never twice the minimum.

## When to use

- Databases and file systems, where a node is a page and reads dominate.
- Any index too large for memory.
- Prefer a B+ tree when range queries matter.

## Pitfalls

- Choosing m from key count rather than block size.
- Splitting anywhere but the median, which can leave a half below the minimum.
- Forgetting the root is exempt from the minimum.
