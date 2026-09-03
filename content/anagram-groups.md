# Group anagrams with a hash map

## Intuition

Two words are anagrams when they contain the same letters in a different order. Grouping a list by anagram pairwise would be far too slow, so the hash map gives every word a canonical key instead.

Sorting a word's letters produces the same string for all of its anagrams: `listen`, `silent` and `enlist` all become `eilnst`. That sorted string is the map key, and the value is the list of original words that produced it. One pass builds every group, and the map's values are the answer.

On the canvas, watch each word's letters sort into its key, then watch the word join an existing bucket or open a new one. Unrelated-looking words snap together when their keys match. Output order follows the order in which each key was first seen.

## Pseudocode

```text
function GROUP-ANAGRAMS(words)
  groups ← empty map from key to list
  for each word w in words
    key ← characters of w sorted and joined
    if key not in groups then groups[key] ← empty list
    append w to groups[key]
  return the lists in groups
```

## Complexity

- Each of `n` words is sorted at `O(k log k)` for word length `k`, and the map operations are expected `O(1)`, so the total is `O(n·k log k)`.
- Best, average and worst coincide because every word is sorted regardless of how the groups turn out.
- Space is `O(n·k)`: every word is stored once in a group and every distinct key once in the map.
- A 26-entry letter-count key would replace the sort with `O(k)` work.

## When to use

- Clustering strings by any property reducible to a canonical form.
- Deduplicating records that differ only by ordering.
- Prefer a letter-count key when words are long or the alphabet is small.
- Prefer a trie when prefix queries are also needed.

## Pitfalls

- Strings have no `sort`; they must be spread into an array first, as the code does.
- Case and whitespace are not normalised, so `Listen` and `silent` land in different groups.
- Default sort compares UTF-16 code units, so surrogate pairs may not sort as expected.
- Sorting is wasteful for long words; the count array is cheaper.
