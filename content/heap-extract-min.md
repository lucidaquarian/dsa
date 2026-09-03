# Min-heap extract (sift down)

## Intuition

The minimum of a min-heap is at index 0, so reading it is trivial. The work is removing it while keeping the array a complete tree whose parents are no larger than their children.

Move the last leaf into the vacated root slot, which preserves completeness, then sift it down: compare it with its two children, swap with the smaller child if that child is smaller, and repeat from the new position. Choosing the smaller child guarantees the value that rises is no larger than its sibling.

On the canvas the root disappears, the last element jumps to the top, and a single path of swaps descends the tree, lighting the two children compared at each step.

## Pseudocode

```text
procedure EXTRACT_MIN(heap)
  min = heap[0]
  last = pop from end of heap
  if heap is empty then return min
  heap[0] = last
  i = 0
  loop
    l = 2i + 1; r = l + 1; smallest = i
    if l in range and heap[l] < heap[smallest] then smallest = l
    if r in range and heap[r] < heap[smallest] then smallest = r
    if smallest == i then break
    swap heap[i], heap[smallest]
    i = smallest
  return min
```

## Complexity

- Each iteration does at most two comparisons and one swap and descends one level, so the loop is bounded by the height, about log n.
- Best is O(1): the heap has one element, or the relocated leaf is already no larger than both children.
- Average and worst are O(log n): the moved element was a leaf and usually sinks most of the way back.
- Space is O(1); the array shrinks in place.

## When to use

- Repeatedly serving the highest-priority item: shortest paths, schedulers, merging k sorted lists.
- Heap sort, which is repeated extraction into the tail of the same array.
- Prefer a balanced BST when items must also be removed from the middle.
- Prefer a bucket queue when priorities are small integers.

## Pitfalls

- The one-element case must return before writing the popped value back.
- Swapping with the first smaller child rather than the smallest leaves a larger child above a smaller one.
- Forgetting the range check on the right child when only the left exists.
- Extracting from an empty heap returns `undefined`; callers must guard the size.
