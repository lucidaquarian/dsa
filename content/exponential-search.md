# Exponential search

## Intuition

Binary search needs to know where the array ends before it can start, because its first probe is the midpoint. That is fine for an array in memory and useless for a stream, a generator, or an index into something you can only ask "what is at position i?".

Exponential search finds a bound first. Look at position 1, then 2, then 4, then 8, doubling until the value there is at or past the target. The target, if it exists, now lies between the last bound that was too small and the one that was not — and that range is at most half the size of the bound. Binary search inside it.

The doubling costs about log i probes, where i is where the target actually sits, and the binary search inside costs another log i. So the whole thing is O(log i), not O(log n). When the answer is near the front of a very long array — or an unbounded one — that is the difference between four probes and forty.

It also composes: the bound-finding step alone is how you search a sorted structure of unknown length, and the technique is sometimes called galloping search for that reason.

## Pseudocode

```text
procedure EXPONENTIAL-SEARCH(a, target)
  if a[0] = target then return 0
  bound ← 1
  while bound < length(a) and a[bound] < target
    bound ← bound × 2                       // double until the target is passed
  lo ← bound ÷ 2
  hi ← min(bound, length(a) − 1)
  return BINARY-SEARCH(a, target, lo, hi)   // then search only inside
```

## Complexity

O(log i) time, where i is the target's position — never worse than O(log n), and much better when the answer is early. O(1) space. Both halves cost about the same, which is why doubling rather than tripling is the usual choice.

## When to use

Unbounded or unknown-length sorted sequences, and sorted data where hits cluster near the front. Timsort uses the same galloping step when merging runs, to skip quickly over a long stretch that all belongs to one side.

## Pitfalls

The bound can overshoot the array, so the upper end needs clamping before the binary search. Checking position 0 separately is not optional — the doubling starts at 1 and would never look there. And like every method here, the sequence must be sorted.
