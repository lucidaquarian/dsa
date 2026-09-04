# Sliding window: longest run under a limit

## Intuition

How long can a run of neighbouring values be before its total passes a limit? Trying every run costs O(n²), and nearly all that work repeats: the run from 3 to 9 shares almost everything with the run from 3 to 8.

Keep one window instead. Take in the next value on the right; if the total is now over the limit, drop values from the left until it is not. The window is always the longest legal one ending where it currently ends, so the largest it ever reaches is the answer.

Why this is linear is not obvious, since there is a loop inside a loop. The left edge only ever moves right, and can do so at most n times in the whole run — so the inner loop is not "up to n per step" but "n in total". The two edges take 2n steps between them however the work falls. That is an amortised argument, the same one that makes a growing array cheap.

On the canvas the window is shaded, and a dropped value dims as the left edge passes it.

## Pseudocode

```text
procedure LONGEST-AT-MOST(a, limit)
  best ← 0; sum ← 0; lo ← 0
  for hi from 0 to length(a) − 1
    sum ← sum + a[hi]                  // grow on the right
    while sum > limit
      sum ← sum − a[lo]; lo ← lo + 1   // shrink on the left
    best ← max(best, hi − lo + 1)
  return best
```

## Complexity

O(n) time: each index is taken in once and dropped at most once, so the inner loop runs n times across the whole pass rather than n times per step. O(1) space.

## When to use

- Longest or shortest run meeting a condition that gets *harder* as it grows: sums under a limit, substrings without a repeat, at most k distinct values.
- Fixed-size windows, where the left edge simply follows the right at a set distance.
- If the condition can go false, true, then false again as the window grows, this argument breaks and you need something else.

## Pitfalls

- Negative values break it: adding one can *reduce* the total, so shrinking from the left no longer restores legality. Use prefix sums instead.
- Update the answer after shrinking, not before, or an illegal window gets counted.
- Shrinking must stop when the window is empty, or the left edge runs past the right.
