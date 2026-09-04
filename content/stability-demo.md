# Stable and unstable, side by side

## Intuition

A sort is **stable** when values that compare equal come out in the order they went in. Both rows sort the same values by the same key, and both are correct — a sort is not obliged to be stable — but only one keeps that order.

The difficulty in showing this is that equal values are by definition indistinguishable. So each value is written key·10 + arrival: the tens digit is the key sorted on, the units digit records where the value started. Nothing compares the units digit — it is a label, so you can read afterwards whether the order survived.

**Insertion sort** shifts a value left only while the key behind it is *strictly* greater; at an equal key it stops. A value can never move past an equal one, so stability comes free from the comparison being `>` rather than `≥`.

**Selection sort** finds the smallest remaining key and swaps it into place from wherever it was. That swap throws whatever was in that position across the whole gap — possibly past several equal keys. The result is correct, but the arrival order inside a group of equal keys is gone.

This matters whenever the values are keys attached to something. Sort employees by name, then by department: a stable sort leaves each department alphabetised. Multi-key sorting by repeated passes — what radix sort does — is only correct on a stable sort.

## Pseudocode

```text
// stable: stop at an equal key
while j > 0 and key(a[j − 1]) > key(v)
  a[j] ← a[j − 1]; j ← j − 1

// unstable: swap in from a distance, across anything in between
best ← index of smallest key in a[i..n−1]
swap a[i], a[best]
```

## Complexity

Both rows are O(n²), which is beside the point: stability is not a cost question. Merge and Tim sort are stable; quick and intro sort are not. It is a property of how a sort moves values, not how fast.

## When to use

Prefer a stable sort whenever records carry more than the key, or when sorting by several keys in successive passes. On bare numbers stability makes no observable difference, so take whichever is faster.

## Pitfalls

Using `≥` instead of `>` in insertion sort's inner loop destroys stability while still sorting correctly — no correctness test catches it. Library sorts differ: `Array.prototype.sort` is stable, C++'s `std::sort` is not, and `std::stable_sort` exists for that reason.
