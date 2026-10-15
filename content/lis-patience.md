# Longest increasing subsequence: O(n log n)

## Intuition

The patience method keeps a compact summary instead: `tails[k]` is the smallest possible last element of an increasing subsequence of length `k + 1`.

The `tails` array is always sorted, so the place for a new value `x` is found by binary search: the first tail not less than `x`. If `x` exceeds every tail it extends the longest chain and the array grows; otherwise it overwrites the tail found, which tightens that length unless the same value was already there.

On the canvas, watch the binary search narrow `lo` and `hi`, then either append or overwrite. The array only ever grows in length, and its contents are not in general a valid subsequence of the input.

## Pseudocode

```text
procedure LIS(a)
  tails := empty
  for each x in a do
    lo := 0, hi := length(tails)
    while lo < hi do
      mid := (lo + hi) / 2
      if tails[mid] < x then lo := mid + 1 else hi := mid
    tails[lo] := x
  return length(tails)
```

## Complexity

- Each of the `n` elements does one binary search over at most `n` tails, costing `O(log n)`, so total time is `O(n log n)`.
- Increasing input grows `tails` to `n` and makes every search `O(log n)`; the bound quoted for best, average and worst is `O(n log n)`.
- Space is `O(n)` for `tails` in the worst case, when the input is already increasing.

## When to use

- Large inputs where only the LIS length is needed.
- To recover the sequence, store predecessor pointers alongside each placement.
- Reach for the `O(n²)` version when `n` is small.

## Pitfalls

- Reading `tails` as the answer is a classic mistake; it holds the best tail for each length, not a chain.
- Changing `tails[mid] < x` to `<=` switches to non-decreasing.
- Setting `hi = length - 1` prevents the append case and caps the answer.
