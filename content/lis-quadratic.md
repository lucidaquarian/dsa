# Longest increasing subsequence: O(n²)

## Intuition

A subsequence keeps elements in their original order but may skip any of them. The longest increasing subsequence is the longest whose values strictly rise; `[3, 1, 4, 1, 5, 9, 2, 6]` has LIS length four, for example `1, 4, 5, 9`.

Define `len[i]` as the length of the longest increasing subsequence ending exactly at index `i`. Any such subsequence extends an earlier one ending at some `j < i` with `a[j] < a[i]`, or starts fresh with length one. Checking every earlier `j` and keeping the best gives the recurrence; the answer is the maximum over all `len[i]`.

On the canvas, watch each `i` scan back over all earlier indices. Cells with smaller values light up as candidates, and `len[i]` grows only when a longer chain appears. Storing the chosen `j` lets a reconstruction pass trace the subsequence backwards.

## Pseudocode

```text
procedure LIS(a)
  len[0 .. n - 1] := 1
  for i := 1 to n - 1 do
    for j := 0 to i - 1 do
      if a[j] < a[i] and len[j] + 1 > len[i] then
        len[i] := len[j] + 1
  return max(len)
```

## Complexity

- For each `i` the inner loop examines all `i` earlier positions, about `n²/2` comparisons in total, so time is `O(n²)`.
- The comparisons run whether or not `a[j] < a[i]` holds, so sorted, reversed and random inputs cost the same: best, average and worst are `O(n²)`.
- Space is `O(n)` for `len`, plus another `O(n)` if predecessors are stored for reconstruction.

## When to use

- Small to medium inputs where the subsequence itself must be recovered; predecessor links make that direct.
- When the comparison is a general predicate rather than plain `<`, since no sorted structure is required.
- Reach for the `O(n log n)` patience version when only the length is needed or `n` is large.
- Longest chain of pairs and box stacking use the same double loop after sorting.

## Pitfalls

- Using `<=` instead of `<` computes the longest non-decreasing subsequence, a different problem.
- Returning `len[n - 1]` instead of the maximum is wrong: the LIS need not end at the last element.
- `Math.max(...len)` on an empty array returns `-Infinity`; guard `n = 0`.
- The visualisation shows long chains discovered late, so early large `len` values are not final.
