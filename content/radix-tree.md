# Compressed trie (radix tree)

## Intuition

A plain trie spends one node per character. Store `roman`, `romul`, `ruben` and `ruber`: thirteen nodes — but look at what most of them do. At the node for `ro` there is one way on and no word ends there: it offers no choice and records nothing, existing only to satisfy one node per character.

Delete every such node and the tree still works. A run of single-child nodes ending no word collapses into one edge carrying the whole run as its label: `r`, then `ube`, then `n` or `r`. Eight nodes instead of thirteen, storing the same four words. What survives is the root, the branch points and the ends of words, so the tree grows with the *word list*, not with the total characters.

Searching changes in one way. Labels match whole or not at all. Looking for `rub`, the walk takes the `r` edge, then meets the label `ube` with only `ub` left. The query stops inside the label, and no node sits mid-edge to carry an end-of-word mark, so `rub` is a miss. A plain trie has a node for every prefix and never meets this case; a compressed one must reject it, or it reports strings the dictionary never held.

## Pseudocode

```text
COMPRESS(node)
  for each child c of node
    label ← c, end ← child
    while end has one child and ends no word
      label ← label + that character    // the run decides nothing
      end ← that child
    edge(label) ← COMPRESS(end)

FIND(node, query)
  while query is not empty
    label ← edge label starting with query[0]
    if none, or query does not start with label
      return nothing                   // includes stopping mid-label
    strip label from query; follow the edge
  return node
```

## Complexity

A search still costs O(k) character comparisons for a query of length k, but takes one step per branch point rather than one per character, so far fewer node visits. Space is O(total length of the words), in O(number of words) nodes, with the characters held in labels rather than spread over nodes.

## When to use

IP routing tables, filesystem and URL prefix matching, and dictionaries of long keys sharing long runs.

## Pitfalls

Accepting a partial label match is the classic bug, and it looks right on short labels. Insertion is harder than in a trie: a word diverging mid-label means splitting that edge in two. With few shared prefixes, compression saves nothing and costs the label handling.
