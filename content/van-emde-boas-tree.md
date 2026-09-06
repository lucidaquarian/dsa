# Van Emde Boas tree

## Intuition

A balanced search tree finds a successor in log n comparisons, where n is how many keys are stored.
If the keys are integers from a known universe of size u, that can be beaten: log log u, which for
64-bit keys is six steps regardless of how many keys there are.

The idea is to split the universe rather than the keys. Treat an index as two halves of its bits:
the high half says which cluster, the low half says where in the cluster. Store one small structure
per cluster, and one more — the summary — over a universe of √u recording which clusters are
occupied.

Now a successor query has two cases. If the key's own cluster holds anything above it, recurse into
that cluster: a universe of √u, so half the bits. If it does not, the answer is the smallest member
of the next occupied cluster, and finding which one that is is a successor query on the summary —
again half the bits. Either way one recursive call on half the bits, so T(u) = T(√u) + O(1), which
solves to log log u.

The price is space. The structure is laid out over the whole universe, not over the keys, so it
costs O(u) whether it holds three keys or three million.

## Pseudocode

```
successor(v, x):
  c, i = high half of x, low half of x
  if v.cluster[c] has something above i:
    return c * sqrt(u) + successor(v.cluster[c], i)
  next = successor(v.summary, c)
  if next is none: return none
  return next * sqrt(u) + min(v.cluster[next])
```

## Complexity

One recursive call per level and the levels halve the bit count, so O(log log u) for successor,
predecessor, insert, delete and membership. Space is O(u), which is the catch — a y-fast trie gets
the same query bound in O(n) space by hashing, at the cost of being randomised.

## When to use

Integer keys from a bounded universe with many successor queries: priority queues over time slots,
IP lookups, scheduling wheels. For arbitrary comparable keys it does not apply at all.

## Pitfalls

The min is stored outside the recursion in a real implementation, which is what makes insert O(log
log u) rather than O(log u); leaving it in is the usual mistake. And at a universe of sixteen, as
here, the recursion costs more than a scan — the bound is asymptotic and needs a large universe
before it means anything.
