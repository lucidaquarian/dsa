# Fibonacci heap

## Intuition

A Fibonacci heap is a binomial heap that will not tidy up until forced. Insert pushes a one-node tree into a root list and stops: no link, no walk, no comparison beyond the running minimum. Merging concatenates two root lists. Both are O(1).


The bill arrives at extract-min. The minimum's children are promoted to the root list, which is then consolidated: walk it once with a table holding one root per degree, linking any two of equal degree, exactly as a binomial heap's carrying does. All the skipped linking lands here.

Decrease-key is what the structure exists for. Rather than sift a key upward it cuts the offending subtree out whole and drops it in the root list — O(1) however deep the node sat. Cutting freely would leave trees too sparse for their degree, so each node carries a mark bit: a first lost child sets it, a second cuts the node loose too, and that can cascade upward. The marks keep a tree of degree k holding at least F(k+2) nodes — hence the name.

The bounds are amortised, so on a heap small enough to watch this does more work than a binary heap, not less.

## Pseudocode

```text
procedure INSERT(h, key)                 // O(1): no link, no walk
  h.roots.append(node(key)); update h.min
procedure EXTRACT_MIN(h)
  promote min's children to h.roots; remove min
  byDegree ← [ ]                         // consolidate: a binary counter
  for r in h.roots
    while byDegree[degree(r)] exists
      r ← LINK(r, take byDegree[degree(r)])
    byDegree[degree(r)] ← r
  h.min ← smallest root                  // a scan

procedure DECREASE_KEY(h, x, key)
  x.key ← key; if key < x.parent.key: CUT(h, x)

procedure CUT(h, x)
  p ← x.parent; move x to h.roots; x.mark ← false
  if p is a root then return
  if not p.mark then p.mark ← true; return
  CUT(h, p)                              // cascade
```

## Complexity

Insert, merge, find-min and decrease-key are O(1) amortised; extract-min and delete are O(log n) amortised. A single extract-min is O(n) worst case, when a long root list consolidates. Space is O(n) plus a mark bit per node.

## When to use

Where decrease-key vastly outnumbers extract-min: Dijkstra and Prim on dense graphs, where the bound drops to O(E + V log V). In practice the pointer chasing loses to a pairing heap.

## Pitfalls

Failing to clear a mark when a node joins the root list breaks the degree bound, and a cascade must stop at a root, since a root is never marked. The bounds are amortised: no single call shows them.
