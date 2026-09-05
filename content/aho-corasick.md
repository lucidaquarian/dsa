# Aho-Corasick

## Intuition

Searching a text for one pattern is well understood. For a thousand patterns, a single-pattern search reads the text a thousand times. Aho-Corasick reads it once.

The first move is to put every pattern into one trie. Patterns beginning alike share nodes, so the trie is the size of the distinct prefixes, not the sum of the pattern lengths, and one step advances every pattern starting with what has been read.

The second move makes the walk work. Say the current node spells "she" and the next character continues no pattern. Restarting at the root throws away what was read, and is unnecessary: the last two characters were "he", so if "he" starts a pattern, continue there. So each node gets a **failure link** to the node spelling the longest proper suffix of its path that is still a path in the trie. Follow it on a mismatch, and the text position never moves backwards.

One piece is easy to miss. "he" ends inside "she", so a walk landing on "she" has just seen "he" too — a different node. So each node reports its own patterns *and* everything its failure target reports, inherited along the same links. Without that, nested patterns are silently dropped.

## Pseudocode

```text
procedure AHO-CORASICK(text, patterns)
  build a trie of the patterns; mark where each ends
  for each node breadth-first
    f ← the parent's failure target
    while f ≠ root and f has no step on c: f ← f.fail
    node.fail ← f's step on c, or the root
    node.out ← node.out ∪ node.fail.out     // inherit nested patterns
  cur ← root
  for i ← 0 to |text| − 1
    while cur ≠ root and cur has no step on text[i]: cur ← cur.fail
    cur ← cur's step on text[i], or the root
    report cur.out as ending at i
```

## Complexity

O(n + m + z): text length, total pattern length, and number of matches — all three unavoidable. Space is O(m).

## When to use

Virus and intrusion signatures, spam filters, tokenisers with a keyword set, and any search where the patterns are fixed and the text arrives once. `fgrep` is built on it.

## Pitfalls

Forgetting to inherit the output sets loses every nested pattern, and the search still looks right on patterns with no shared suffixes. Failure links must be built breadth-first, since a node's target depends on its parent's. And matches overlap and nest freely, so their count is bounded by the output, not the text.
