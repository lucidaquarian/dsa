# Naive pattern matching

## Intuition

Find every position where a pattern of length m occurs in a text of length n. The brute-force method tries every candidate shift: align the pattern at position `s`, compare character by character, and record a match if all m characters agree.

The one idea is a sliding window of width m. After each attempt, successful or not, the window moves one place right and comparison restarts from the first pattern character. Nothing from the previous attempt is reused, which keeps the method simple and also makes it slow on repetitive input.

On the canvas the window slides one cell at a time. Matching characters light up left to right until a mismatch stops the inner loop, and a full match marks the current shift.

## Pseudocode

```text
procedure NAIVE_SEARCH(text, pattern)
  matches = []
  for s = 0 to n - m do
    j = 0
    while j < m and text[s + j] == pattern[j] do j = j + 1
    if j == m then append s to matches
  return matches
```

## Complexity

- There are n - m + 1 shifts, each costing between one and m comparisons.
- Best is O(n): every shift fails on its first character, so one comparison per shift.
- Average is O(n + m) on random text, since a mismatch is expected within a constant number of characters.
- Worst is O(n·m) when text and pattern share long repeated prefixes, such as `aaab` in `aaaaaaa`; nearly every shift compares almost all m characters.
- Space is O(1) apart from the output list.

## When to use

- Short patterns, small texts or one-off searches where simplicity wins.
- A correctness reference when testing faster matchers.
- Use Knuth-Morris-Pratt when the worst case matters or the pattern is repetitive.
- Use Rabin-Karp when searching for many patterns of the same length at once.

## Pitfalls

- The shift loop must stop at n - m, or comparisons read past the text.
- An empty pattern matches at every position, including n.
- Restarting at `j = 0` after a partial match discards work; the canvas shows the same characters rechecked.
- Overlapping matches are reported here; advancing by m after a match would miss them.
