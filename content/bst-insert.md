# BST insert

## Intuition

A binary search tree keeps every key to the left of a node smaller than the node and every key to the right larger or equal. Inserting a new value therefore means finding the one empty slot where it belongs without breaking that ordering.

The idea is that the search for that slot is itself a binary search: compare the new value with the current node, step left if it is smaller and right otherwise, and stop as soon as the required child is missing. The new node is always attached as a leaf, so no existing links need to move.

On the canvas the highlight walks a single root-to-leaf path, lighting one node per comparison, and then a new leaf appears at the end of that path. Nodes off the path are never touched.

## Pseudocode

```text
procedure INSERT(root, value)
  if root is null then return new Node(value)
  cur = root
  loop
    if value < cur.value then
      if cur.left is null then cur.left = new Node(value); break
      cur = cur.left
    else
      if cur.right is null then cur.right = new Node(value); break
      cur = cur.right
  return root
```

## Complexity

- Each loop iteration does one comparison and moves one level down, so the cost is the depth of the slot reached.
- Best and average are O(log n): a random insertion order produces a tree whose height is logarithmic, so the walk is short.
- Worst is O(n): inserting already sorted keys makes every node have only a right child, the tree degenerates into a list and the walk visits every node.
- Space is O(1) because the loop is iterative; only `cur` and the new node are allocated, whichever the height.

## When to use

- A dynamic ordered set where keys arrive in a roughly random order and both lookups and insertions are needed.
- As the building block for range queries, predecessor and successor, and in-order iteration.
- Reach for an AVL or red-black tree when the input may be sorted or adversarial and the O(n) worst case is unacceptable.
- A hash table is faster when only equality lookups are needed and order does not matter.

## Pitfalls

- Inserting sorted or nearly sorted data: watch the tree grow into a long chain down one side.
- Duplicates go right in this version; a tree that puts them left, or rejects them, will behave differently under deletion and traversal.
- Forgetting the empty-tree case, where the new node must become the root and be returned.
- Assuming O(log n) without balancing: the height, not the size, determines the cost of every later operation.
