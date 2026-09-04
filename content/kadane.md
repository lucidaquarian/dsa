# Maximum subarray (Kadane's)

## Intuition

Which run of neighbouring values adds to the most? With negative numbers in the mix this is not simply "take everything" — a bad stretch in the middle may or may not be worth crossing to reach the good stretch beyond it.

Kadane's answer is to ask a smaller question at every index: what is the best run *ending here*? That has only two candidates. Either it is this value on its own, or it is the best run ending at the previous index, extended by this value. Whichever is larger is the answer for this index, and the largest across all indices is the answer overall.

The reason it collapses to two candidates is worth pausing on. Any run ending here that is longer than one value must contain a run ending at the previous index — and if that inner run were not the best one, swapping in the best would improve the total. So only the best matters, and only one number needs carrying forward.

Read the rule the other way and it becomes a decision: carry the running total forward if it helps, and abandon it if it has gone negative, because a negative prefix makes anything it is attached to worse. On the canvas, watch the run restart exactly when that happens.

## Pseudocode

```text
procedure MAX-SUBARRAY(a)
  best ← a[0]; here ← a[0]
  for i from 1 to length(a) − 1
    here ← max(a[i], here + a[i])      // start again, or extend
    best ← max(best, here)
  return best
```

## Complexity

One pass and two numbers: O(n) time and O(1) space. Tracking where the best run starts and ends costs two more variables and no extra time.

## When to use

- Best contiguous stretch of anything signed: profit runs, signal windows, scoring.
- As the template for the "best ending here" family, which includes maximum product, and best sum with one deletion allowed.
- For the largest sum of *any* subset rather than a contiguous run, just add up the positives — a different, easier question.

## Pitfalls

- Starting `best` at 0 rather than `a[0]` gives 0 on an all-negative array, when the answer is the least negative value.
- The empty subarray is usually not allowed. If it is, the answer is never below zero and the code differs.
- The running total resets when it would drag the next value down, which is not the same as resetting whenever a value is negative.
