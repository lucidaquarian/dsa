# BST insert

## Intuition

A binary search tree keeps every key in a node's left subtree smaller than the node and every key in its right subtree larger or equal. Inserting a value means finding the one empty slot where it fits without breaking that ordering.

The search for that slot is itself a binary search: compare the new value with the current node, step left if smaller and right otherwise, and stop as soon as the required child is missing. The new node always becomes a leaf, so no existing links move.

On the canvas the highlight walks a single root-to-leaf path, one node per comparison, and a new leaf appears at its end. Nodes off the path are never touched.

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

- Each iteration does one comparison and descends one level, so the cost is the depth of the slot reached.
- Best and average are O(log n): random insertion order gives a tree of logarithmic height.
- Worst is O(n): sorted input makes every node have only a right child, and the walk visits every node.
- Space is O(1) because the loop is iterative and allocates only the new node.

## When to use

- A dynamic ordered set where keys arrive in roughly random order.
- The base for range queries, predecessor and successor, and in-order iteration.
- Use an AVL or red-black tree when input may be sorted and the O(n) worst case is unacceptable.
- Use a hash table when only equality lookups matter.

## Pitfalls

- Sorted or nearly sorted input: watch the tree grow into a chain down one side.
- Duplicates go right here; a tree that puts them left behaves differently under deletion.
- Forgetting the empty-tree case, where the new node must be returned as the root.
- Height, not size, determines the cost of every later operation.
