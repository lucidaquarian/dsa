# Boyer-Moore

## Intuition

Every other matcher here reads the text left to right. Boyer-Moore aligns the pattern and compares from the *right*, which lets it skip characters it never looks at — the rare algorithm that gets faster as the pattern gets longer. The skipping comes from two rules, each answering: given what just went wrong, how far can the pattern safely move?

**Bad character.** The text character that caused the mismatch is known. If it is nowhere in the pattern, no alignment overlapping it can work, so the pattern jumps clean past it; if it is, the furthest-right copy slides under that position. Either way it is one table lookup.

**Good suffix.** The characters right of the mismatch had already matched, and that suffix must appear again wherever the pattern lands. So the rule asks where else in the pattern it occurs, or failing that how much of it is also a prefix — KMP's border reasoning, applied to suffixes.

Both propose a shift and the larger is taken. Neither is safe alone: the bad character rule can propose a *backwards* shift, and the good suffix rule is what stops the search standing still.

## Pseudocode

```text
procedure BOYER-MOORE(text, p)
  last ← last index in p of each character
  gs ← good-suffix shifts of p
  s ← 0
  while s ≤ |text| − |p|
    j ← |p| − 1
    while j ≥ 0 and p[j] = text[s + j]      // right to left
      j ← j − 1
    if j < 0
      report a match at s; s ← s + gs[0]
    else
      s ← s + max(j − last[text[s + j]], gs[j + 1])   // whichever jumps further
```

## Complexity

O(n / m) at best — sublinear, since whole stretches are never read. O(n) on average over a reasonable alphabet, O(n·m) at worst. Space is O(m + k) for the two tables.

## When to use

Searching long texts over a wide alphabet: it is what `grep` and most editors are built on. Its advantage shrinks as the alphabet narrows, so DNA and binary are better served by KMP or Z.

## Pitfalls

The bad character rule alone can shift backwards, so the maximum with the good suffix rule is not optional — without it the search loops forever. The good-suffix table is fiddlier than it looks and is where most implementations go wrong. And the promise is about skipped characters, not matches: one that degenerates to a shift of one still returns the right answers.
