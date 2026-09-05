# Why path compression pays for itself

## Intuition

Union-find without path compression can degenerate into a chain: every element hanging off the one below it, so a find from the bottom walks the whole way up. That is the shape this page starts in, deliberately — union by rank would never build it, and the question is whether a structure that has ended up there can dig itself out.

Path compression is one extra line. Having found the root, walk the path a second time and point every node on it straight at the root. The find you just paid for is now the last expensive one along that path.

Watch the counters. The first find costs *n* − 1 hops, the worst case, and there is no hiding it. Every find after it costs one. Turn compression off and run the same queries: the chain stays as deep as it was, and each find pays full price again.

That is a stronger statement than "the average is small". The expensive call is not merely rare — it is expensive *because* it is doing the work that makes the later calls cheap. Flattening the path costs no more than walking it, which you were paying anyway, so compression is free up to a constant factor.

Combined with union by rank, the amortised cost per operation is O(α(*n*)), where α is the inverse Ackermann function. It stays below 5 for any *n* that fits in the universe, so the operations are constant time in every practical sense — but the bound genuinely is not constant.

## Pseudocode

```text
find(x)
  root ← x
  while parent[root] ≠ root      // first walk: locate the root
    root ← parent[root]
  while parent[x] ≠ root         // second walk: re-hang the path
    next ← parent[x]
    parent[x] ← root
    x ← next
  return root
```

## Complexity

O(α(*n*)) amortised per operation with union by rank, O(log *n*) with compression alone, O(*n*) for a single find in the worst case, O(*n*) space.

## When to use

Always, when writing a disjoint set. It costs one loop and removes the structure's only failure mode: Kruskal, connectivity queries and cycle detection all rely on it.

## Pitfalls

Compressing in a recursive find and blowing the stack on a deep chain. Compressing while also tracking sizes or distances to the root, which the re-hanging invalidates. And reading O(α(*n*)) as literally constant: it is not, it is just never bigger than 4.
