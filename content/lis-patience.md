# Longest increasing subsequence: O(n log n)

## Intuition

The quadratic LIS scans every earlier element for each new one. The patience method keeps a compact summary instead: `tails[k]` is the smallest possible last element of an increasing subsequence of length `k + 1`. Smaller tails are better because they leave more room for later elements to extend the chain.

The `tails` array is always sorted, so the right place for a new value `x` is found by binary search: the first tail not less than `x`. If `x` exceeds every tail it extends the longest chain and the array grows; otherwise it replaces the tail found, tightening that length. The final length of `tails` is the LIS length.

On the canvas, watch the binary search narrow `lo` and `hi` over the tails, then either append or overwrite. The array only ever grows, and its contents are not themselves a valid subsequence.

## Pseudocode

```text
procedure LIS(a)
  tails := empty
  for each x in a do
    lo := 0, hi := length(tails)
    while lo < hi do
      mid := (lo + hi) / 2
      if tails[mid] < x then lo := mid + 1
      else hi := mid
    tails[lo] := x
  return length(tails)
```

## Complexity

- Each of the `n` elements does one binary search over at most `n` tails, costing `O(log n)`, so total time is `O(n log n)`.
- Sorted or reversed input still runs the search every time, so best, average and worst are all `O(n log n)`; the array simply grows to `n` or stays at length one.
- Space is `O(n)` for `tails` in the worst case, when the input is already increasing.

## When to use

- Large inputs where only the LIS length is needed; this version does not reconstruct the subsequence.
- To recover the sequence, record for each element the position it filled plus a predecessor pointer, then walk back from the last append.
- Reach for the `O(n²)` version when `n` is small or the comparison is not a total order.
- Longest non-decreasing subsequence uses the same code with `<=` in the search.

## Pitfalls

- Reading `tails` as the answer is a classic mistake; it holds the best tail for each length, not a chain.
- Changing `tails[mid] < x` to `<=` switches to non-decreasing with no other visible change.
- Setting `hi = length - 1` prevents the append case and caps the answer.
- A linear scan instead of binary search silently reverts to `O(n²)`.
