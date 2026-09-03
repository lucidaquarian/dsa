# Tree traversals

## Intuition

A traversal visits every node of a binary tree exactly once. What differs between traversals is only the order, and that order is chosen by deciding when a node is reported relative to its two subtrees.

In-order reports a node between its left and right subtrees, which on a binary search tree yields keys in sorted order. Pre-order reports a node before its children, so the root comes first, which is useful for copying or serialising a tree. Post-order reports children first, so a node is seen only after everything beneath it, which suits deletion and bottom-up computation. Level-order abandons recursion, using a queue to visit nodes breadth first, row by row.

On the canvas the three recursive traversals trace the same left-hugging path around the tree; only the moment a node is emitted changes. Level-order sweeps horizontally, and the queue can be watched filling and draining.

## Pseudocode

```text
procedure INORDER(n)
  if n is null then return
  INORDER(n.left); emit n.value; INORDER(n.right)

procedure PREORDER(n)
  if n is null then return
  emit n.value; PREORDER(n.left); PREORDER(n.right)

procedure POSTORDER(n)
  if n is null then return
  POSTORDER(n.left); POSTORDER(n.right); emit n.value

procedure LEVELORDER(root)
  queue = [root] if root is not null else []
  while queue is not empty do
    n = dequeue(queue); emit n.value
    if n.left then enqueue(n.left)
    if n.right then enqueue(n.right)
```

## Complexity

- Every node is emitted once and each link is followed once, so all four traversals run in O(n) in the best, average and worst cases; there is no early exit.
- The recursive traversals hold one stack frame per level of the current path, so their space is O(h), where h is the height: logarithmic for a balanced tree, n for a chain.
- Level-order stores a queue whose size can reach the widest level of the tree.

## When to use

- In-order to read a binary search tree in sorted order or to validate it.
- Pre-order to serialise or clone a tree so the structure can be rebuilt in one pass.
- Post-order to free nodes or compute values that depend on children, such as heights and subtree sizes.
- Level-order when nearest-first order matters, as in printing by depth or finding the shallowest match.

## Pitfalls

- Deep or degenerate trees can overflow the call stack; an explicit stack removes the O(h) recursion risk.
- Mixing up where the emit sits changes the output order entirely, and the visualisation makes the shift obvious.
- Level-order with `shift` on an array is quadratic for large trees; a proper queue keeps it linear.
- Traversing while mutating the tree invalidates the walk.
