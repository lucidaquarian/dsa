# Segment tree with lazy propagation

## Intuition

Adding `k` to every value in a range, done honestly, is a walk to every leaf in it — as expensive as
touching the array. But look at what that walk does to a node whose slice lies wholly inside the
range: its sum rises by `k` times the width of the slice, and that is all.

So stop there. Raise the node's own sum, and park a tag on it recording that everything beneath it
still owes `k`. The node is now correct and its descendants are stale — a lie the tree can keep
as long as nobody looks. The update ends at the same few covering nodes a query would take.

The debt is paid on the way down. Before any later operation opens a tagged node it pushes the tag
into both children — raising their sums and their tags — and clears it. Work happens only
where someone looks.

## Pseudocode

```
apply(node, lo, hi, k):
  sum[node] += k * (hi - lo + 1)
  if lo < hi: lazy[node] += k

push(node, lo, hi):
  if lazy[node] == 0: return
  apply(left, lo, mid, lazy[node]); apply(right, mid+1, hi, lazy[node])
  lazy[node] = 0

update(node, lo, hi, l, r, k):
  if r < lo or hi < l: return
  if l <= lo and hi <= r: apply(node, lo, hi, k); return
  push(node, lo, hi)
  update(left, ...); update(right, ...)
  sum[node] = sum[left] + sum[right]
```

## Complexity

The covering nodes of a range are the ones a query would take: at most two per level, so `O(log n)`
of them. A range update stops at exactly those, constant work each, so it costs `O(log n)` rather
than the `O(r − l)` of the honest walk. Each push is constant work charged to a node the walk was
opening anyway, so it changes nothing asymptotically. One tag per node adds `O(n)` storage.

## When to use

When updates come as ranges rather than points, and the update composes: add a constant, assign a
constant, multiply. It is the standard answer to range-add, range-sum.

## Pitfalls

Reading `sum[node]` after descending without pushing gives a stale answer — wrong by a plausible
amount rather than obviously wrong. Tags must compose: two pending adds
combine, but an add under a pending assign does not. And forgetting to recompute a parent after its
children return leaves the tree quietly wrong.
