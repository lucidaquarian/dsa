# Root-to-leaf path sum

## Intuition

Is there a way down from the root to a leaf whose values add up to a given number?

The trick is to carry the *remainder* rather than the running total. At each node, subtract its value from what is still owed and hand the smaller number down. By the time you reach a leaf, the question has shrunk to "is nothing left?" — a comparison against zero, with no need to remember the path or add anything back up.

That reframing is what makes it a one-line recursion. A node succeeds if either child succeeds with the reduced target. A leaf succeeds if the remainder landed exactly on zero. An empty slot always fails — and note that this is not the same as a leaf. Treating a null child as a success is the classic bug: a node with one child would report a path that stops halfway down.

The `or` between the two children short-circuits. If the left subtree finds a path, the right is never looked at, so a lucky tree finishes in the height of the tree rather than the size of it. When nothing is found there is no shortcut to take: every leaf gets reached, which is why the worst case is the whole tree.

Backtracking is implicit. The remainder is a parameter, so returning from a call restores the caller's value automatically — nothing to undo. Only when you want to *report* the path does an explicit push and pop appear, and forgetting the pop is where a correct yes-or-no answer starts printing a wrong path.

## Pseudocode

```text
function PATH-SUM(n, left)
  if n = null: return false
  rest ← left − n.value
  if n is a leaf: return rest = 0
  return PATH-SUM(n.left, rest) or PATH-SUM(n.right, rest)
```

## Complexity

O(n) time in the worst case, less when the short circuit fires early. Space is O(h) for the stack, plus O(h) again if the path itself is kept.

## When to use

Any downward accumulation: path sums, counting paths with a property, checking a bound holds along every route. Negative values break nothing here, but they do rule out pruning when the remainder goes below zero.

## Pitfalls

Treating a null child as a leaf. Pruning on a negative remainder when values may be negative. And forgetting to pop when reporting the path.
