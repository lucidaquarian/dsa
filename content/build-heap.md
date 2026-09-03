# Build min-heap (heapify)

## Intuition

Turning an arbitrary array into a min-heap by inserting each element in turn costs O(n log n). The bottom-up approach is cheaper because most nodes of a complete binary tree sit near the leaves and have almost nothing beneath them.

Every leaf is already a one-element heap. Starting from the last node with a child, at index `n/2 - 1`, and walking backwards to the root, sift each node down into the subtree below. When a node is processed both its subtrees are already heaps, so one sift down merges them.

On the canvas the processing order runs right to left and bottom to top. Early nodes barely move; the root, processed last, may sink through the whole height.

## Pseudocode

```text
procedure BUILD_HEAP(heap)
  for i = floor(n / 2) - 1 down to 0 do
    SIFT_DOWN(heap, i)

procedure SIFT_DOWN(heap, i)
  loop
    l = 2i + 1; r = l + 1; smallest = i
    if l < n and heap[l] < heap[smallest] then smallest = l
    if r < n and heap[r] < heap[smallest] then smallest = r
    if smallest == i then return
    swap heap[i], heap[smallest]
    i = smallest
```

## Complexity

- A sift down from a node of height h costs O(h), and a complete tree has about n / 2^(h+1) nodes at height h.
- Summing h · n / 2^(h+1) over all heights converges to a constant times n, so the total is O(n) in every case; best, average and worst coincide.
- The leaves, half the array, are skipped entirely; only the few nodes near the root pay the full log n.
- Space is O(1): the sift is iterative and the array is rearranged in place.

## When to use

- Initialising a priority queue from a known batch of items.
- The first phase of heap sort.
- Finding the k smallest elements of a large array after a linear build.
- Not needed when items arrive one at a time; ordinary insertion is then natural.

## Pitfalls

- Starting at the last index instead of `n/2 - 1` wastes half the work on leaves that cannot move.
- Sifting up at each node instead of down still yields a heap but loses the linear bound.
- Checking only one child can leave a parent above a smaller child.
- An off-by-one in the child range check reads past the array.
