# Count set bits (Brian Kernighan's method)

## Intuition

The obvious way to count the 1s in a number is to look at every column: shift, test the low bit, repeat. That costs one step per column, thirty-two of them for an ordinary integer, whether the number is 0xFFFFFFFF or 1.

Kernighan's method costs one step per 1 instead. The whole thing rests on what subtracting 1 does. Find the lowest 1 in the number; everything below it is 0. Borrowing turns that lowest 1 into a 0 and turns every 0 below it into a 1, and leaves everything above it untouched. So `n` and `n - 1` agree exactly on the columns above the lowest 1, and disagree from there down.

AND them together and you keep the agreement and lose the rest: the lowest 1 vanishes, and nothing else changes. Repeat until nothing is left, counting the rounds. Each round removes exactly one 1, so the count of rounds is the count of 1s.

The last round shows the idea at its clearest. When a single 1 remains, subtracting 1 turns every column below it on and that column off, so the two rows share no column at all and the AND is zero.

The same expression is useful on its own, without any counting: `n & (n - 1)` clears the lowest set bit, and `n & -n` isolates it.

## Pseudocode

```text
procedure COUNT-SET-BITS(n)
  count ← 0
  while n ≠ 0
    n ← n and (n − 1)      // subtracting 1 rewrites the lowest 1 and all below
    count ← count + 1      // so the AND clears exactly one bit
  return count
```

## Complexity

O(number of set bits) — at worst the width of the type, at best one round, and never more work than the naive scan. O(1) space.

## When to use

Population counts on sparse masks, Hamming distance by counting the 1s in an XOR, and iterating over the members of a small set held as a bitmask.

## Pitfalls

The loop is wrong for negative numbers in languages where the sign bit misbehaves under shifting or where `n - 1` on the minimum value overflows; count on an unsigned type. Testing only the returned number will not catch a loop that inspects every column instead — count the rounds too. And where the processor has a population-count instruction, it beats this comfortably.
