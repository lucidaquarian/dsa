# Suffix trie and suffix tree

## Intuition

Append a character occurring nowhere else — `$` — and insert every suffix into an ordinary trie. Every substring is now a path from the root, and every suffix ends on a leaf of its own, because no suffix is a prefix of another any more. That is a suffix trie. It holds one node per distinct substring: quadratic in the text.

Most of those nodes decide nothing: one way on is no choice, and they exist only because a trie spends a node per character. Collapse each run of them onto the edge below, carrying the run as that edge's label, and the trie becomes the **suffix tree**. What survives is the root, the branch points and the leaves. Leaves are as many as characters, and every internal node branches, so the tree stays under 2n nodes while still holding every substring.

Searching changes in one way, the opposite of what compression does to a dictionary. A query stopping part way along a label is a **hit**: every position on an edge is a real substring. Where the walk stops, the leaves below are where the query occurs.

## Pseudocode

```text
BUILD(s)
  insert every suffix s[i..] into a trie, marking i
  COMPRESS(root)

COMPRESS(node)
  for each child edge (c, child)
    label ← c, end ← child
    while end has exactly one child   // decides nothing
      label ← label + it; end ← that child
    edge(label) ← COMPRESS(end)

CONTAINS(tree, q)
  at ← root
  while q not empty
    e ← edge out of at starting with q[0]
    if none, or the two disagree, return NO
    if len(q) ≤ len(e.label) return YES  // mid-label counts
    strip e.label; at ← e.to
```

## Complexity

Building this way is O(n²): the trie has a node per distinct substring. Ukkonen's construction reaches O(n) by following suffix links — the arrow from the branch point spelling `xα` to the one spelling `α` — instead of descending from the root each time. This page draws those links but builds the tree the slow way, and says so. A query costs O(m).

## When to use

Substring queries, longest repeated and longest common substrings, and matching statistics against one fixed text.

## Pitfalls

Without the terminal, suffixes end in the middle of edges with nowhere to record them. Rejecting a query that stops mid-label is right for a dictionary and wrong here. Its constant factor is why suffix arrays displaced it.
