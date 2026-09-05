# Anagram check

## Intuition

Two words are anagrams when one is a rearrangement of the other: the same letters, each used the same number of times. Rearrangement is exactly what a count forgets, so counting is the natural test.

The cheapest check comes first and settles most negatives: an anagram cannot change the length, so words of different lengths are not anagrams and no letter needs reading at all.

Past that, tally the letters. One map, one pass over each word: add one for every letter of the first, subtract one for every letter of the second. If the words use the same letters equally often, every count ends at zero. If any ends non-zero, some letter appears more in one word than the other, and that alone settles it.

Counting each word separately and comparing the maps works too, at the cost of a second structure.

The obvious alternative is to sort both words and compare. It is shorter and correct, and costs a log factor: O(n log n) against O(n). It also destroys the words.

What "the same letter" means is where the real difficulty lives. Case, accents, and whether a letter written two ways counts once are decisions about the problem, not about the algorithm.

## Pseudocode

```text
procedure IS-ANAGRAM(a, b)
  if |a| ≠ |b| then return false     // settled without reading a letter
  count ← empty map
  for each c in a: count[c] ← count[c] + 1
  for each c in b: count[c] ← count[c] − 1
  for each n in count:
    if n ≠ 0 then return false       // one letter over or short is enough
  return true
```

## Complexity

O(n) time and O(k) space for the alphabet — 26 counters for lower-case English, or a map for anything wider. Sorting instead is O(n log n) time and O(n) space.

## When to use

Validating word puzzles, grouping anagrams (the same count, used as a key), and as the small case of the general question of whether two multisets are equal.

## Pitfalls

A set of letters is not a count: "aab" and "abb" use the same letters and are not anagrams. Unicode makes "the same letter" genuinely hard — case folding differs by language, and a letter with an accent may be one code point or two. And a fixed array of 26 counters silently mishandles anything outside that alphabet, which a map does not.
