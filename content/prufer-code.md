# Prüfer code

## Intuition

The Prüfer code turns each labelled tree on n nodes into a short sequence, and turns every such sequence back into a tree, so counting the sequences counts the trees.

To encode, strip the tree one leaf at a time. Take the leaf with the smallest label, write down the node it hung from, and delete it. Stop when two nodes are left. Each of the n − 2 steps writes one label, so the code has length n − 2.

Decoding rests on one observation. A node is written down once for every leaf cut off it, and its own final edge is never recorded, so a node appearing k times in the code has degree k + 1. In particular, a node absent from the code is a leaf. That is enough to replay the stripping backwards: the first leaf removed was the smallest label missing from the code, and it hung from the first entry. Restore that edge, drop the neighbour's remaining degree by one, and repeat; the last two nodes wanting an edge are joined.

Encoding and decoding are inverses, so the map is a bijection: there are exactly n^(n−2) labelled trees, which is Cayley's formula.

## Pseudocode

```text
procedure ENCODE(tree)
  repeat n − 2 times
    leaf ← the smallest-labelled node of degree 1
    append its single neighbour to the code, then delete the leaf

procedure DECODE(code, labels)
  degree[v] ← 1 + (number of times v appears in code)
  for each entry u of code
    leaf ← the smallest label with degree 1 not yet used
    add the edge leaf–u; degree[leaf] ← 0; degree[u] ← degree[u] − 1
  join the two labels still of degree 1
```

## Complexity

Both directions run n − 2 rounds. Scanning for the smallest eligible leaf each round is O(n), giving O(n²); a heap or a single ordered sweep brings that to O(n log n) or O(n). Space is O(n) for the degrees and the code.

## When to use

- Sampling a labelled tree uniformly at random: draw n − 2 labels independently and decode.
- Counting or enumerating labelled trees, or trees with prescribed degrees.

## Pitfalls

- Record the *neighbour*, never the leaf. The leaf is recoverable; the neighbour is not.
- "Smallest" must be a fixed total order used by both halves, or the round trip drifts.
- The code alone does not name the node set, so keep the labels alongside it.
