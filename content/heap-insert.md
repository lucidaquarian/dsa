# Min-heap insert (sift up)

## Intuition

A binary min-heap stores a complete binary tree in a flat array so that every parent is no larger than its children. The minimum is always at index 0, the children of `i` are at `2i + 1` and `2i + 2`, and the parent is at `(i - 1) / 2` rounded down.

To insert, append the value at the end of the array, which keeps the tree complete but may break the ordering with its parent. Then sift up: while the value is smaller than its parent, swap the two and continue from the parent's slot. Every other parent-child pair is untouched, so when the swaps stop the heap is valid again.

On the canvas the new value appears as the last leaf and bubbles along a single path towards the root; the array view shows the same swaps.

## Pseudocode

```text
procedure INSERT(heap, value)
  append value to heap
  i = last index
  while i > 0 do
    parent = floor((i - 1) / 2)
    if heap[parent] <= heap[i] then break
    swap heap[parent], heap[i]
    i = parent
```

## Complexity

- The loop follows the leaf-to-root path, and a complete binary tree of n nodes has height about log n, so at most that many comparisons and swaps occur.
- Best is O(1): the appended value is already no smaller than its parent, and the loop exits on the first comparison.
- Average and worst are O(log n); a new minimum travels the full height.
- Space is O(1): the array grows by one slot and the loop keeps only an index.

## When to use

- Priority queues where the smallest item is served next: Dijkstra, Prim, event simulation.
- Streaming the k smallest or largest items from a long sequence.
- Use a balanced BST when arbitrary removal or ordered iteration is also needed.
- Use build-heap rather than repeated insertion when all values are known up front.

## Pitfalls

- Using `<` instead of `<=` in the stop test swaps equal keys needlessly.
- Miscomputing the parent index; index 0 has no parent and must end the loop.
- Sifting up cannot repair an element that was made larger; that needs sift down.
- Swapping the comparison gives a max-heap that looks complete on the canvas but returns the wrong element.
