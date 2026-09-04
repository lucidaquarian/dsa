# Array rotation (reversal method)

## Intuition

Rotate an array left by k: the first k values belong at the end, the rest belong at the front. The obvious method copies into a second array, which costs O(n) extra space. The obvious in-place method shifts everything one place, k times, which costs O(nk).

The reversal trick gets there in three passes and no extra space. Reverse the first k values. Reverse the remaining n − k. Now reverse the whole array.

Why that works is easier to see backwards. The answer you want is the second block followed by the first block. Reversing the whole array of "block A then block B" gives "reversed B then reversed A" — the blocks have swapped places, but each is back to front. So if you turn each block back to front *first*, the final reverse undoes that damage at the same time as it swaps them. Two wrongs, arranged to cancel.

On the canvas each stage is bracketed as it happens, so the two half-reversals and the full one are easy to tell apart.

## Pseudocode

```text
procedure ROTATE-LEFT(a, by)
  n ← length(a); k ← by mod n
  REVERSE(a, 0, k − 1)                 // the part that belongs at the end
  REVERSE(a, k, n − 1)                 // the part that belongs at the front
  REVERSE(a, 0, n − 1)                 // flip both back the right way round
  return a

procedure REVERSE(a, i, j)
  while i < j
    swap a[i], a[j]; i ← i + 1; j ← j − 1
```

## Complexity

Three reversals touch each value at most twice, so O(n) time and about n swaps in total. O(1) space: nothing is held aside beyond a single temporary inside the swap.

## When to use

Any cyclic shift of a buffer, ring, or window. It is also the standard way to move a block of a list from one place to another: rotating a sub-range is exactly this operation applied to a slice.

## Pitfalls

Forgetting `k mod n` breaks on shifts larger than the array. A negative shift needs `((by mod n) + n) mod n` to land in range. Rotating right by k is rotating left by n − k, and mixing the two up is the usual off-by-one.
