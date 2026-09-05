# Trie: insert, search and prefix

## Intuition

A hash set answers "is this word in the dictionary?" and nothing else. Ask "does any word start with `car`?" and it must read every key.

A trie stores the spelling instead of the word. Each edge carries one character, so the path from the root to a node *is* the string that node stands for, and words beginning alike walk the same nodes before parting company. Every operation walks one node per character, so its cost is the length of the query, not the size of the dictionary. And because prefixes are shared physically, the structure costs the distinct prefixes, not the sum of the word lengths.

What makes a path a word is the subtle part. Reaching a node only proves some word *starts* this way, so each node carries an end-of-word mark, set where a word ends. A whole-word search walks, then reads the mark; a prefix search walks and stops. In `{cat, card, care}` the node for `car` exists, so `car` is a prefix — yet it carries no mark, so `car` is not a word. Drop the mark and the two questions collapse into one wrong answer.

Autocomplete costs nothing extra: walk to the prefix node and collect the marked nodes beneath it.

## Pseudocode

```text
INSERT(root, word)
  node ← root
  for each character c of word
    if node has no child on c: add one    // reuse, never overwrite
    node ← node.child[c]
  node.isWord ← true

FIND(root, s)                             // node spelling s, or nothing
  node ← root
  for each character c of s
    if no child on c: return nothing
    node ← node.child[c]
  return node

HAS-WORD(w)   ≡ FIND(w) exists, marked
HAS-PREFIX(p) ≡ FIND(p) exists
COMPLETE(p)   ≡ marked nodes under FIND(p)
```

## Complexity

Insert and both searches walk one node per character: O(k) for a query of length k, whatever the dictionary holds. Autocomplete is O(k plus the subtree) — optimal, since the output must be produced. Space is O(total length of the words), less when prefixes are shared.

## When to use

Autocomplete, spell-checkers, routing tables, and any lookup keyed by prefix or longest match. Prefer a hash set when only exact membership matters.

## Pitfalls

Forgetting the end-of-word mark makes every prefix look like a word. Overwriting a child link rather than reusing it loses whichever word went in first. Over a large alphabet the child map per node is the real memory cost, which compressed variants address.
