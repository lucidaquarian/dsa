# Word break

## Intuition

Can "catsanddog" be cut into dictionary words? Taking the longest word you can at each step fails, and fails in a way worth seeing: on "catsandog" it grabs "cats", then "and", and is left with "og". Backing up is not optional here.

So stop asking about the whole string and ask about prefixes. A prefix of length *j* can be cut up exactly when some dictionary word ends at *j* **and** the prefix before that word can be cut up too. That second condition does the work: it is the same question about a shorter prefix, already answered. The empty prefix can, trivially, which starts the whole thing off.

The table is one boolean per length, filled left to right, each entry looking back for a word that bridges the gap. Each prefix is priced once and read many times, which turns an exponential search into a quadratic scan.

Watch the false entries when the answer is no: some shorter prefixes may still be true. Where they are, a greedy cut can walk into a dead end the table sees around — with `ab, abc, cd` in the dictionary, greedy takes "abc" out of "abcd" and is stuck on "d", while the table splits it as "ab" + "cd". The table never commits to a cut; it records that one *exists* and lets later positions decide whether it was useful. To recover the words, record where each successful prefix's final word started and walk back from the end.

## Pseudocode

```text
ok[0] ← true
for end ← 1 to n
  for start ← 0 to end − 1
    if ok[start] and s[start..end) in dict
      ok[end] ← true; from[end] ← start; break
return ok[n]
```

## Complexity

O(*n*²) prefix pairs, each costing a substring and a lookup, so O(*n*²·*L*) with *L* the longest word — or O(*n*·*L*) if a trie replaces the set, since only word-length suffixes need trying. O(*n*) space.

## When to use

Segmenting an unspaced string: languages without spaces, tokenising a run-together identifier, or any decision that decomposes into a prefix and one final piece.

## Pitfalls

Being greedy. Forgetting `ok[0] = true`, which makes everything false. And storing the pieces as you find them rather than reconstructing from the end — a word found at one length is only part of the answer if that length is on the path back.
