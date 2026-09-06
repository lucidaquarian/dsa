# Suffix automaton

## Intuition

A suffix automaton is the smallest machine that reads a string and says whether it is a substring of a fixed text: start at state 0, one transition per character, and never running out means the string occurs.

The surprise is the size. A text of n characters has about n²/2 distinct substrings, yet fewer than 2n states suffice. States stand not for strings but for *sets* of strings ending in exactly the same positions: in `banana`, `an` and `ban` end in the same places, so one state serves both.

It is built online: appending a character makes one state for the new prefix, then walks up the **suffix links** — each pointing at the class of the longest proper suffix ending elsewhere too — adding a transition on that character to every suffix lacking one. The walk stops at the first state that has one. If that state is exactly one character longer it is the class wanted; if longer, its strings no longer all end in the same places, so the class **splits** and a clone takes the short ones, with the same transitions and link. That split is the only extra state, and it keeps the count linear.

## Pseudocode

```text
EXTEND(c)
  cur ← new state, len[cur] ← len[last] + 1
  p ← last
  while p ≠ -1 and p has no transition on c
    next[p][c] ← cur; p ← link[p]
  if p = -1 then link[cur] ← root
  else
    q ← next[p][c]
    if len[p] + 1 = len[q] then link[cur] ← q
    else                             // q holds too much
      clone ← copy of q, len = len[p] + 1
      while p ≠ -1 and next[p][c] = q
        next[p][c] ← clone; p ← link[p]
      link[q] ← link[cur] ← clone
  last ← cur

DISTINCT = Σ over v ≠ root of len[v] − len[link[v]]
```

## Complexity

At most 2n − 1 states and 3n − 4 transitions, by counting splits: each character adds one state and at most one clone. Construction is O(n) for a fixed alphabet, O(n log |Σ|) with a map per state; both loops are amortised constant. Testing a string costs O(m).

## When to use

Many substring queries against one text; counting distinct substrings; longest common substring; occurrence counts.


## Pitfalls

The clone must copy the transitions and the link of the state it splits, and must not become `last`. Skipping it leaves a machine that accepts the right strings but loses the lengths the counting needs.
