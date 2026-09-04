# Radix sort (most significant digit)

## Intuition

The least-significant version starts at the last digit and needs every pass before anything is in order. Starting at the *first* digit inverts that.

Split the values into ten buckets by their leading digit. After that one pass the array is already in rough order: everything beginning with 1 precedes everything beginning with 2, and nothing will change that. Each bucket is then finished on its own by the same method on the next digit down, and the buckets never look at each other again.

That independence is the whole difference. LSD is iterative and touches every value on every pass. MSD is recursive and can stop early: a bucket holding one value is finished, and a bucket whose values share every remaining digit is finished too. On data with varied leading digits, most of the work disappears after the first split.

It costs something. LSD reuses one bucket array across passes; MSD needs buckets at every level, so space grows with depth. And values must be fixed-width or padded — otherwise "9" sorts before "10", because the leading digits say so.

That last point is exactly why MSD is the natural choice for strings, where lexicographic order really is what you want: dictionary order *is* most-significant-first.

## Pseudocode

```text
procedure RADIX-SORT-MSD(a, place)
  if length(a) ≤ 1 or place < 0 then return a  // one value, or no digits left
  buckets ← ten empty lists
  for each v in a
    append v to buckets[digit(v, place)]       // split on the leading digit first
  return concatenation of
    RADIX-SORT-MSD(bucket, place − 1) for each bucket
```

## Complexity

O(d(n + b)) at worst, as for LSD, but often far less: the recursion stops as soon as a group is settled, so values with distinct leading digits are never examined again. Space is O(n + b·d), worse than LSD, since buckets exist at every level.

## When to use

Strings and variable-length keys, where most-significant-first is the order actually wanted, and any data where the leading digits spread values out quickly. It is the basis of MSD string sorts and of burstsort.

## Pitfalls

Numbers of different lengths need padding, or the ordering is wrong rather than merely slow. The recursion goes d levels deep, so deep radixes need an explicit stack. And the base case matters: forgetting that a single value is already sorted turns a fast algorithm into a slow one.
