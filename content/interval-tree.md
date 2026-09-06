# Interval tree (stabbing query)

## Intuition

Which of these intervals cover the point p? A search tree ordered by start cannot say: an interval beginning far to the left may still reach past p, so no subtree can be dismissed on its starts alone.

One extra number per node fixes it. Let m be the largest endpoint anywhere in the node's subtree. If m is below p, everything down there finishes before p, and the whole subtree goes on one comparison. The label is free: an insertion updates m on the nodes it passes anyway.

The search then makes two decisions per node: look left only when the left child's m still reaches p, and right only when p is at or past this node's start, since everything to the right starts later. The rest is an ordinary descent, with whole subtrees falling away either side — and the count of those cuts is the only visible difference between this and a scan.

## Pseudocode

```text
INSERT(x, lo, hi)
  if x is null then return new node (lo, hi) with m ← hi
  x.m ← max(x.m, hi)                    // fixed up on the way down
  descend left if lo < x.lo, else right

STAB(x, p, out)
  if x is null then return
  if x.lo ≤ p ≤ x.hi then out.add(x)
  if x.left ≠ null and x.left.m ≥ p then STAB(x.left, p, out)
  if x.right ≠ null and p ≥ x.lo then STAB(x.right, p, out)
```

## Complexity

A query touches O(log n) nodes per interval reported: O(log n + k) for k answers on a balanced tree, against O(n) for a scan of the list. Insertion is one descent, O(log n): updating m costs nothing beyond a visit already made. Space is O(n). Nothing here balances the tree, so sorted starts still degrade every bound to O(n); put the augmentation on a red-black tree for the guarantee.

## When to use

- Overlap questions on ranges: clashing bookings, genome features, address ranges.
- When intervals arrive and leave between queries, ruling out a static structure.
- Not for a fixed set queried offline: a sweep over sorted endpoints beats it.

## Pitfalls

- Testing the current node's m rather than the child's prunes far less while every answer stays right, so only a count of the cuts notices.
- m is the maximum over the whole subtree, not over the node's own interval.
- Deletion must recompute m along the path, or the tree overstates its reach.
