# Z-algorithm

## Intuition

The Z array describes a string against itself: z[i] is the length of the longest prefix of the whole string that starts again at position i. Searching is then free — glue the pattern, a separator and the text together, and every position where z[i] equals the pattern's length is an occurrence. The separator need only be a character neither string uses, so no match can run out of the pattern into the text.

The saving comes from remembering one interval, [l, r]: the rightmost stretch matched so far that is also a copy of the string's own prefix. Call it the box.

When the next position i lies inside the box, the box is a copy of the prefix, so i looks like position i − l near the front. Whatever was worked out there applies here, without reading a character. The caution is the edge: the copy is guaranteed only as far as r, so the reused value is clipped there.

That clipping is what makes it linear: every comparison either extends the box's right edge or is the one failure that ends a position, and the edge only moves forwards. So the total is bounded by twice the length, however repetitive the string.

## Pseudocode

```text
procedure Z-ARRAY(s)
  z[0] ← 0; l ← 0; r ← 0                  // the rightmost prefix copy
  for i ← 1 to |s| − 1
    if i < r
      z[i] ← min(r − i, z[i − l])         // the mirror, clipped at the edge
    while i + z[i] < |s| and s[z[i]] = s[i + z[i]]
      z[i] ← z[i] + 1                     // each one pushes r right
    if i + z[i] > r
      l ← i; r ← i + z[i]
  return z
```

## Complexity

O(n + m) time and space, for the concatenated string and its Z array. That space is the honest cost against KMP, which stores only the pattern's table.

## When to use

Pattern matching where you would reach for KMP, and finding the borders and periods of a string: z[i] answers questions about every prefix at once.

## Pitfalls

The separator must appear in neither string, or a match crosses it and reports a length that does not exist. Off-by-one on the clip is the classic bug: taking z[i − l] uncapped gives an answer the string does not support. And matches are indices into the concatenation, so subtract the pattern length and one.
