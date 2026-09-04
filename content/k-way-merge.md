# K-way merge with a heap

## Intuition

Several sorted lists, to be combined into one. Concatenating and sorting costs O(n log n) and throws away the order already in each list — information that was expensive to produce.

Merging directly keeps it. The next value of the answer is always the smallest front among the lists: each is sorted, so none can hide anything smaller behind its own front. Take it, advance that list, repeat.

Scanning all k fronts each time costs k comparisons per value, so O(nk). But the fronts are the only candidates and they change one at a time — exactly what a heap is for. Keep them in a min-heap: the root is the smallest, and after taking it only one list advances, so only one entry changes. That is one O(log k) operation rather than a fresh scan.

The heap holds at most one entry per list, so it stays small however long the lists are. Each entry must carry which list it came from: the value alone does not say where to find its successor.

The saving grows with k. At k = 2 a heap is pointless — that is ordinary merging, and a direct comparison wins on constants. By k = 100, the gap between 100 comparisons per value and about 7 decides whether it is feasible.

## Pseudocode

```text
procedure K_WAY_MERGE(lists)
  heap ← empty min-heap keyed by value
  for i, list in lists
    if list not empty then heap.push({value: list[0], list: i, at: 0})
  out ← []
  while heap not empty
    {value, list, at} ← heap.extractMin()
    out.append(value)
    if at + 1 < lists[list].length
      heap.push({value: lists[list][at+1], list, at: at+1})
  return out
```

## Complexity

O(n log k) time for n values across k lists, O(k) space. Concatenate-and-sort is O(n log n); scanning every front is O(nk). Repeated pairwise merging is also O(n log k), and is the usual choice when the lists are files rather than memory.

## When to use

External sorting, merging sorted runs from disk; combining sorted index segments in a search engine or database; merging k streams of events by timestamp.

## Pitfalls

Storing only the value loses track of which list to advance. Forgetting to skip empty lists at the start pushes an undefined front. And the comparison must be on the value alone — including the list index in the key silently orders equal values by which list they came from, which matters if the merge is meant to be stable.
