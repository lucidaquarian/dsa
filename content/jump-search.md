# Jump search

## Intuition

Binary search is optimal for comparisons on a sorted array, so why look at anything else? Because binary search jumps about. It lands at the middle, then a quarter along, then somewhere else entirely — and on storage where seeking is expensive, or data that arrives in blocks, that scattering costs more than the comparisons saved.

Jump search only ever moves forward. Divide the array into blocks and check the last value of each. If that value is still below the target, nothing in the block can be the target, so skip the whole block in one step. As soon as a block ends at or past the target, the answer is inside it or nowhere, and a short walk through that one block finishes the job.

The block size is the only choice to make, and it is a balance: bigger blocks mean fewer jumps but a longer walk at the end. With n values and a block size of k, the cost is about n/k jumps plus k steps. That is smallest when k is √n, giving about 2√n looks in total.

Slower than binary search's log n, and deliberately so — the reward is that every access moves forward, in order.

## Pseudocode

```text
procedure JUMP-SEARCH(a, target)
  k ← ⌊√length(a)⌋
  at ← 0
  while at < length(a) and a[min(at + k, length(a)) − 1] < target
    at ← at + k                             // the whole block is too small
  for i ← at to min(at + k, length(a)) − 1
    if a[i] = target then return i          // walk the one block that could hold it
  return not found
```

## Complexity

About n/k jumps and k final steps, minimised at k = √n for O(√n) time and O(1) space. Worse than binary search asymptotically, better than a linear scan, and every access is a forward step.

## When to use

Sequential media where jumping backwards is expensive — tape, spinning disks, streamed or paged data — and singly linked structures where you can only move forward anyway. It is also the shape behind square-root decomposition, which uses the same block trick for range queries.

## Pitfalls

The array must be sorted, exactly as for binary search. A block size that is not about √n throws away the balance and the whole benefit. And the final walk must stop at the end of the array, not the end of the block, or the last partial block reads past it.
