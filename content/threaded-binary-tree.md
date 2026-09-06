# Threaded binary tree

## Intuition

A binary tree of n nodes has 2n child slots and needs only n − 1 to hold itself together. The other n + 1 sit empty, costing memory and saying nothing.

An in-order traversal keeps asking one question: having finished here, where next? A recursive walk answers with the call stack, an iterative one with an explicit stack; either holds a whole root-to-leaf path at its deepest. The answer, though, is fixed by the shape and never changes.

So write it into the empty slots. A node with no right child stores its in-order successor there, a node with no left child its predecessor, and one bit per slot says which it holds. Exactly two slots stay empty: the first node has no predecessor, the last no successor.

The walk then needs one variable. Start at the leftmost node; visit it, then follow the thread if the right slot holds one, else descend to the leftmost node of the right subtree. No stack, no recursion, no parent pointers. The contrast worth measuring is memory: zero cells against the stack walk's peak, the height of the tree — and n on a tree gone to a chain.

## Pseudocode

```text
THREAD(root)                       // one in-order pass
  prev ← null
  for node in inorder(root)
    if node.left is empty then thread node.left ← prev
    if prev.right is empty then thread prev.right ← node
    prev ← node

WALK(root)
  node ← leftmost(root)
  while node ≠ null
    visit node
    if node.right is a thread then node ← node.right
    else node ← leftmost(node.right)
```

## Complexity

The walk visits each node once and follows each thread or left edge at most once: O(n) time, as the stack walk is, in O(1) extra space rather than O(h). Threading is one in-order pass. The saving is real but modest — it reclaims space already paid for, at the cost of two bits per node.

## When to use

- Memory-tight settings where an in-order pass must run without a stack: embedded code, or a collector walking a heap it cannot allocate in.
- Iterators that resume mid-traversal: a threaded node knows its own successor.
- Rarely otherwise: the bits complicate insertion and deletion.

## Pitfalls

- Every child read must first ask whether the slot holds a child or a thread; forgetting once loops for ever.
- The leftmost descent must follow real left children only, never a predecessor thread.
- Insertion and deletion must rethread the neighbours, where the complexity lives.
