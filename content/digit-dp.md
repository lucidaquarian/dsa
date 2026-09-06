# Digit DP

## Intuition

"How many numbers below 10¹⁸ have a digit sum under 40?" You cannot count them one at a time. You can build them one digit at a time, left to right, and almost nothing about a prefix matters afterwards.

Two prefixes of the same length with the same digit sum are interchangeable, with one exception. If a prefix is still *exactly equal* to the matching prefix of the bound N, its next digit is capped by N's next digit. If it is already strictly below N, nothing constrains it: every remaining position may hold any of the ten digits.

That exception is one bit of state, the *tight* flag, and it is what makes digit DP a technique rather than a table. There is only ever **one** tight prefix — N's own — so a single marked cell stands in for the constraint.

The frame worth watching is the release. The tight prefix takes a digit strictly below N's; from that moment the number is smaller than N whatever follows, and the prefix joins the free pool for good. Every prefix in the table arrives through exactly one such release, or is N itself.

The rest of the state is whatever the question needs — here the digit sum so far, capped, since a digit sum only grows.

## Pseudocode

```text
free ← empty multiset of digit sums;  tight ← 0
for each position k of N
  for d in 0 .. N[k] − 1:  free += tight + d        # released
  tight ← tight + N[k]  (or dead, if over the cap)  # still tight
  for each (sum, count) in free
    for d in 0 .. 9:  next[sum + d] += count
  free ← next
answer ← |free| + (tight alive ? 1 : 0)
```

## Complexity

O(*d* · *S* · 10) time and O(*S*) space, for *d* digits and *S* the widest state — against N + 1 for counting one at a time. The table never notices how large N is, only how long it is written.

## When to use

Counting numbers in a range by a property of their digits: sums, forbidden digits, no two adjacent equal, divisibility by a small modulus. Count up to R and subtract the count up to L − 1.

## Pitfalls

Forgetting that leading zeros are digits — harmless for a digit sum, fatal for "no two equal adjacent". And letting the tight state quietly die when N's own digits break the constraint.
