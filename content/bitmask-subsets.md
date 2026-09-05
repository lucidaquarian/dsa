# Subset enumeration and Gray code

## Intuition

A set of n items has 2^n subsets, and there are 2^n numbers from 0 to 2^n − 1. That is not a coincidence: a number has one bit per item and a subset has one yes-or-no per item, so the two are the same object written differently. Counting from 0 upwards therefore enumerates every subset exactly once, with no recursion, no stack, and nothing to store but the counter. Bit j of the counter says whether item j is in.

That is why bitmask dynamic programming exists: a subset becomes an array index.

Gray code answers a different question. Counting lists every subset, but the *jumps* are large: 0111 to 1000 changes four items at once, because adding 1 flips the lowest 0 and every 1 below it. If visiting a subset means doing real work — adding an item to a structure, recomputing a total, switching a physical output — those jumps cost.

The i-th Gray code is `i ^ (i >> 1)`. Consecutive codes differ in exactly one bit, so consecutive subsets differ by exactly one item: over the whole walk that is 2^n − 1 changes rather than 2^(n+1) − n − 2.

## Pseudocode

```text
procedure SUBSETS(items, gray)
  n ← length of items
  for i ← 0 to 2^n − 1
    mask ← gray ? i xor (i >> 1) : i     // same subsets, different order
    chosen ← empty
    for j ← 0 to n − 1
      if mask and (1 shifted left j) ≠ 0
        add items[j] to chosen           // bit j decides item j
    report(mask, chosen)
```

## Complexity

O(n · 2^n) to list every subset with its members, which is optimal — the output is that large. O(1) space beyond the counter. Reading only the mask, without expanding it, is O(2^n).

## When to use

Bitmask dynamic programming (travelling salesman, assignment problems), brute force over small item sets, and generating test inputs. Gray code where each step drives something physical: rotary encoders, and the state assignments that avoid glitches during a transition.

## Pitfalls

`1 << j` overflows past 31 items in a 32-bit int, and 2^n is unusable well before that anyway. Enumerating submasks of a mask is a different, faster loop (`s = (s - 1) & mask`), not this one. And Gray code's order is not sorted — if you need subsets by size, this is not it.
