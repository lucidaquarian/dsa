# Binomial heap

## Intuition

A binomial tree of order k holds exactly 2^k nodes, and it is two trees of order k−1 joined by a single edge: one root becomes a child of the other. A binomial heap is a forest holding at most one tree of each order.

That constraint is a binary number. A heap of eleven keys is 1011: one tree of eight, one of two, one of one. Merging two heaps is adding those numbers. Walk the orders upward; at each you hold nought, one, two or three trees — one is a sum bit, two link into a carry, three give both. Every carry is one link, and one link is one comparison between two roots.

Nothing is copied and nothing is walked, which is why two heaps of any sizes merge in O(log n) where a binary heap has to rebuild in O(n).

The price is that the minimum sits at no fixed place. It is a root, but which root is not recorded, so finding it scans the root list — one comparison per set bit.

## Pseudocode

```text
procedure UNION(a, b)                  // one tree per order, or none
  carry ← nil
  for k ← 0 to maxOrder
    here ← the trees of order k in a, b, carry
    carry ← nil
    if |here| = 1 then out[k] ← here[0]
    if |here| = 3 then out[k] ← the carried tree
    if |here| ≥ 2 then carry ← LINK(here[0], here[1])
  return out

procedure LINK(x, y)                   // one comparison
  if x.key ≤ y.key then x.children.append(y); return x
  y.children.append(x); return y
```

## Complexity

The union visits each of the ⌊log₂ n⌋ + 1 orders once, so it is O(log n) with one comparison per carry. Insert is a union with a one-node heap; extract-min detaches the smallest root and unions its children back in. Both are O(log n). Space is O(n).

## When to use

When heaps have to be merged. Mergeable priority queues turn up in graph algorithms that combine partial solutions, and in schedulers that fold queues together.

## Pitfalls

The order of a tree is its root's child count, not its height. Finding the minimum is a scan, so a heap answering find-min in a tight loop should cache the pointer. And linking trees of different orders silently destroys the 2^k invariant.
