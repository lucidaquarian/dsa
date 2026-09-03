# Knuth-Morris-Pratt

## Intuition

The naive matcher rechecks text characters after a partial match. Knuth-Morris-Pratt avoids this with the `lps` table: for each prefix of the pattern, the length of its longest proper prefix that is also a suffix.

After a mismatch following j matched characters, the last `lps[j - 1]` of them already equal the start of the pattern, so comparison resumes at index `lps[j - 1]` and the text pointer never moves backwards. The table is built by running the pattern against itself.

On the canvas `i` only ever moves right; on a mismatch watch `j` fall back along the pattern.

## Pseudocode

```text
procedure BUILD_LPS(p)
  lps = array of m zeros; len = 0; i = 1
  while i < m do
    if p[i] == p[len] then len = len + 1; lps[i] = len; i = i + 1
    else if len > 0 then len = lps[len - 1]
    else lps[i] = 0; i = i + 1
  return lps

procedure KMP_SEARCH(text, p)
  lps = BUILD_LPS(p); i = 0; j = 0
  while i < n do
    if text[i] == p[j] then i = i + 1; j = j + 1
    if j == m then record match at i - j; j = lps[j - 1]
    else if i < n and text[i] != p[j] then
      if j > 0 then j = lps[j - 1] else i = i + 1
  return matches
```

## Complexity

- In the search `i` advances at most n times and `j` only falls after rising, so there are at most 2n steps; the same argument bounds the table build by 2m.
- Best, average and worst are therefore all O(n + m); no input forces quadratic behaviour.
- Space is O(m) for the `lps` table, independent of the text length.

## When to use

- Long texts and one pattern with a guaranteed linear bound.
- Streaming input, read strictly left to right.
- Repetitive patterns, where naive matching degrades.
- Use Rabin-Karp for many patterns at once.

## Pitfalls

- Resetting `len` to 0 on a mismatch instead of `lps[len - 1]` gives a wrong table.
- Omitting `j = lps[j - 1]` after a full match misses overlapping occurrences.
- Without the `i < n` guard the final comparison reads past the text.
- An empty pattern makes `lps[j - 1]` index -1; reject it.
