# Manacher's algorithm

## Intuition

The obvious way to find the longest palindromic substring is to pick every centre and grow outwards while the characters match. That is quadratic, and even-length palindromes like "abba" have no character at their centre.

That second problem goes first. Weave a separator between every pair of characters and around the ends: "abba" becomes "#a#b#b#a#". The string now has odd length, every palindrome has a single character at its middle, and the reach of the one centred at i is the length of the palindrome it names in the original.

The quadratic part goes next, by the argument behind the Z-algorithm. Keep the palindrome reaching furthest right, with centre c and edge r. If the next position i is inside it, i has a mirror image 2c − i beyond c, and the stretch around the mirror reflects the stretch around i — so the mirror's answer applies to i for free. Only up to the edge: the reflection is guaranteed only inside the big palindrome, so the value is clipped at r − i.

That clipping buys linearity. Every successful comparison moves the right edge along and the edge never goes back, so there can only be as many successes as positions, plus one failure per centre.

## Pseudocode

```text
procedure MANACHER(text)
  s ← '#' + text with '#' between every pair + '#'
  p ← zeros; c ← 0; r ← 0
  for i ← 0 to |s| − 1
    if i < r
      p[i] ← min(r − i, p[2c − i])        // the mirror, clipped
    while s[i − p[i] − 1] = s[i + p[i] + 1]
      p[i] ← p[i] + 1                     // pushes r right
    if i + p[i] > r
      c ← i; r ← i + p[i]
  return the substring at the largest p
```

## Complexity

O(n) time and space. The separators double the length, so the constant is larger than it looks.

## When to use

Longest palindromic substring, counting all of them, and anywhere palindromic structure matters. For a few queries about one range, hashing is simpler.

## Pitfalls

The answer is a length in the woven string, and halving to get back is where the off-by-one lives. Forgetting the clip at r − i gives palindromes that are not there. And correctness is not the interesting property — expanding around every centre finds the same substring — so an implementation without the mirror shortcut looks right until the input gets long.
