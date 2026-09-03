# Heap sort

## Intuition

Heap sort treats the array as a binary tree stored level by level: the children of index `i` are at `2i + 1` and `2i + 2`. A max-heap keeps every parent at least as large as its children, so the largest value is always at index 0 and can be moved straight to the end.

Two ideas make it work. `siftDown` repairs a heap whose root may be too small by swapping it with its larger child until the property holds. Building the heap bottom-up from the last internal node is cheap; then repeatedly swapping the root with the last unsorted slot and sifting down extracts elements into a sorted tail.

On the canvas, watch the build phase bring the tallest bar to the front, then each round swap it to `end` and a single sift-down path travel from root towards leaves.

## Pseudocode

```text
procedure HEAP-SORT(a)
  n ← length(a)
  for i from ⌊n / 2⌋ − 1 down to 0
    SIFT-DOWN(a, i, n)
  for end from n − 1 down to 1
    swap a[0], a[end]
    SIFT-DOWN(a, 0, end)

procedure SIFT-DOWN(a, i, size)
  loop
    l ← 2i + 1, r ← l + 1, largest ← i
    if l < size and a[l] > a[largest] then largest ← l
    if r < size and a[r] > a[largest] then largest ← r
    if largest = i then return
    swap a[i], a[largest]
    i ← largest
```

## Complexity

Each `siftDown` walks at most one root-to-leaf path: O(log n). Building the heap sifts `n/2` nodes, most near the leaves, totalling O(n). Extraction performs `n − 1` swaps each followed by an O(log n) sift, which dominates: O(n log n). The heap shape never depends on input order, so best, average, and worst are all O(n log n). Space is O(1) because the heap lives inside the array and `siftDown` is iterative.

## When to use

- When a guaranteed O(n log n) bound and O(1) extra space are both required.
- As the fallback in introsort when quick sort recursion grows too deep.
- When only the `k` largest elements are needed, since extraction can stop early.
- Prefer quick sort for average speed, or merge sort when stability matters.

## Pitfalls

- Passing the full length rather than `end` to the sift pulls sorted values back into the heap.
- Each child needs its own `< size` bound check; the right child may not exist.
- Sifting up from the leaves instead of down from the internal nodes is wrong.
- Heap sort is unstable: the canvas shows equal bars leapfrogging during sift-downs.
