# Difference array: range updates in one step

## Intuition

Prefix sums make range *questions* cheap. The difference array is its mirror: it makes range *updates* cheap.

Adding 5 to every value from index 1 to 4 means four writes. A hundred such updates is a lot of writing, much of it overwritten by later updates anyway.

Instead, record only where each change begins and ends. Keep a second array of deltas. To add 5 across a range, add 5 at the start index and subtract 5 just past the end. Two writes, whether the range covers three values or three thousand.

It works because the delta array is read as a *running total*. Adding 5 at index 1 lifts index 1 and everything after it; subtracting 5 at index 5 puts everything from there back down. The lift survives exactly across the range you meant.

Once every update is recorded, one pass turns deltas into answers: sweep left to right keeping a running total, and that total is how much each index has been lifted by. That sweep is a prefix sum — the two techniques are one idea run in opposite directions.

The honest limit: if every range is a single index there is nothing to save, and you have done two writes where one would do.

## Pseudocode

```text
procedure APPLY(d, from, to, delta)
  d[from] ← d[from] + delta                 // lift everything from here on...
  d[to + 1] ← d[to + 1] − delta             // ...and put it back down after here

procedure MATERIALISE(d, a)
  running ← 0
  for i ← 0 to length(a) − 1
    running ← running + d[i]                // a prefix sum of the deltas
    a[i] ← a[i] + running
```

## Complexity

Each update is O(1) regardless of its width. Materialising is a single O(n) pass at the end. So k updates cost O(k + n) rather than O(k × n), and the delta array needs O(n) space — one longer than the array, so a range ending on the last index has somewhere to close.

## When to use

Many range updates followed by one read of everything: booking counts over days, scheduling load, adjustments over a timeline. When reads and writes interleave, a Fenwick or segment tree is the right structure instead.

## Pitfalls

Forgetting the closing subtraction lifts the whole tail. The delta array needs that extra slot, or a range ending last overflows. And the values are only real after the sweep — reading mid-way gives deltas, not answers.
