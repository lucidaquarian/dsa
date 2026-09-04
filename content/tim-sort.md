# Tim sort (simplified)

## Intuition

Merge sort treats every array the same: split to single values, merge back up. But real data is rarely shuffled. Logs arrive nearly in time order, database records come out partly sorted, an item gets appended to an otherwise sorted list. Merge sort cannot tell, and pays full price regardless.

Tim sort looks for the order the data already has. Walk the array and find *runs* — stretches already ascending. A descending stretch counts too: reverse it in place. Then merge the runs exactly as merge sort would, but starting from stretches the data provided rather than from single values.

A short run is not worth merging, so runs below a minimum length are extended by insertion sort — cheap, because the front is already in order and insertion sort is fastest on nearly sorted input.

The payoff shows at both ends. Sorted input is one run: found in a single pass, merged zero times, done in O(n). Shuffled input gives runs of about the minimum length and behaves like merge sort. Nothing in between is worse.

The real implementation adds a run stack with size invariants, and *galloping* — when one run keeps winning a merge, it binary-searches ahead instead of stepping. Both refine the same idea: notice what the data is doing.

## Pseudocode

```text
procedure TIM-SORT(a)
  runs ← empty list
  i ← 0
  while i < length(a)
    j ← end of the ascending run from i  // reverse a descending one to make it ascending
    if j − i < MIN-RUN then
      j ← min(length(a), i + MIN-RUN)
      INSERTION-SORT(a, i, j)            // extend the run by hand
    append (i, j) to runs; i ← j
  while runs has more than one entry
    merge neighbouring pairs of runs
  return a
```

## Complexity

O(n) on data already in order, O(n log n) average and worst case, O(n) space for the merges. Stable, which matters because it is the library sort in Python, Java, Android and Swift, where callers rely on that.

## When to use

By default, for comparison sorting real data — which is why those libraries ship it. Its edge over merge sort is entirely in the runs, so it is best on data with existing structure.

## Pitfalls

The minimum run length is a tuning parameter, not a detail: too small and it becomes merge sort, too large and the insertion sort dominates. Reversing a descending run must be strict, or equal values reorder and stability is lost.
