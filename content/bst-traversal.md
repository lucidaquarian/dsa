# Tree traversals

## Intuition

A traversal visits every node of a binary tree exactly once; what differs is the order, fixed by when a node is reported relative to its subtrees.

In-order reports a node between its left and right subtrees, which on a search tree yields sorted keys. Pre-order reports a node before its children, useful for copying or serialising. Post-order reports children first, which suits deletion and bottom-up computation. Level-order drops recursion for a queue and visits breadth first, row by row.

On the canvas the three recursive traversals trace the same left-hugging path around the tree; only the moment each node is emitted changes. Level-order sweeps horizontally while the queue fills and drains.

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

- Every node is emitted once and every link followed once, so all four run in O(n) in the best, average and worst cases; nothing exits early.
- The recursive traversals hold one stack frame per level of the current path, giving O(h) space, where h is the height: logarithmic when balanced, n for a chain.
- Level-order instead holds a queue as wide as the widest level.

## When to use

- In-order to read a search tree in sorted order or validate it.
- Pre-order to serialise or clone a tree in one pass.
- Post-order to free nodes or compute heights and subtree sizes.
- Level-order when nearest-first order matters, such as finding the shallowest match.

## Pitfalls

- Deep trees can overflow the call stack; an explicit stack avoids the O(h) recursion.
- Moving the emit changes the output order entirely, which the canvas makes obvious.
- `shift` on an array is linear, making level-order quadratic on large trees; use a real queue.
- Mutating the tree during a traversal invalidates the walk.
