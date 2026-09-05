# Bron-Kerbosch: maximal cliques

## Intuition

A clique is a set of nodes all joined to each other; it is maximal when no node can be added. The search grows one clique at a time, carrying three sets: `R`, the clique so far; `P`, the nodes that could still join it; and `X`, the nodes already tried at this point. Both `P` and `X` only ever hold nodes adjacent to everything in `R`.

`R` is maximal exactly when `P` and `X` are both empty: nothing can extend it, and nothing already dealt with could have. `X` is what stops a clique being reported once per ordering of its nodes.

Branching on every node of `P` repeats enormous amounts of work. The fix is a pivot `u` from `P ∪ X`: every maximal clique either contains `u` or misses one of its neighbours, so branching only on `P` minus the neighbours of `u` still finds them all. Choosing the `u` covering most of `P` cuts the branching hardest.

## Pseudocode

```text
procedure BRON-KERBOSCH(R, P, X)
  if P and X are both empty
    report R as a maximal clique
    return
  u ← the member of P ∪ X with the most neighbours in P
  for each v in P \ neighbours(u)
    BRON-KERBOSCH(R ∪ {v}, P ∩ neighbours(v), X ∩ neighbours(v))
    P ← P \ {v}
    X ← X ∪ {v}
```

## Complexity

A graph on `V` nodes can hold up to `3^(V/3)` maximal cliques, so nothing can list them faster in the worst case. With the pivot the recursion tree has O(3^(V/3)) leaves, and the set intersections at each node cost O(V²), so the enumeration is worst-case optimal up to that factor. Without the pivot the tree branches on every candidate instead, and the page counts both to show the gap. Space is O(V²) for adjacency plus O(V) per level.

## When to use

- Small graphs where every maximal clique is wanted: gene groups, conflict sets, social clusters.
- For the largest clique only, a branch and bound with a colouring bound beats this.
- Degeneracy ordering at the top level is the standard improvement for sparse graphs.

## Pitfalls

- Dropping `X` reports each clique many times over.
- Dropping the pivot leaves the answer right and the running time hopeless, so no test that checks only the cliques will notice.
- Taking the candidate list from a `P` that the loop is mutating.
