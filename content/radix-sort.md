# Radix sort (least significant digit)

## Intuition

Counting sort is linear but needs a counter per possible value — hopeless for numbers in the millions. Radix sort keeps the linearity and drops the range dependence by sorting one digit at a time.

Start at the *last* digit. Distribute every value into ten buckets by that digit, then read the buckets back out from 0 to 9. Now repeat on the tens digit, then the hundreds, until the digits run out.

Why starting at the least significant end works is the interesting part, and it rests entirely on stability. After the units pass the array is in order by units. The tens pass then reorders by tens — but values with the same tens digit keep the order the units pass gave them, because the pass is stable. So after two passes the array is in order by the last two digits. By induction, after all the passes it is in order by every digit at once.

Take the stability away and the whole thing collapses: each pass would scramble what the previous one established. This is the clearest example there is of stability being load-bearing rather than a nicety.

Ten buckets suffice however large the numbers get: the range enters only through d, the digit count, which grows as the logarithm of the largest value.

## Pseudocode

```text
procedure RADIX-SORT-LSD(a)
  for place ← 0 to digits(max(a)) − 1
    buckets ← ten empty lists
    for each v in a
      append v to buckets[digit(v, place)]   // in order, so equal digits keep their order
    a ← concatenation of buckets 0 to 9
  return a
```

## Complexity

O(d(n + b)) time for d digits and b buckets, and O(n + b) space. With b fixed at ten this is linear in n for numbers of bounded width. Stable, and it must be.

## When to use

Large volumes of fixed-width keys: integers, dates, fixed-length identifiers, IP addresses. It is often the fastest option in practice, since each pass is a sequential scan that suits cache and hardware well.

## Pitfalls

Using an unstable sort for the per-digit pass silently produces wrong answers on some inputs and right ones on others. Negative numbers need separate handling — the sign is not a digit. And the passes must run least significant first; starting at the other end is a different algorithm with a different structure.
