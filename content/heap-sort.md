# Heap sort

## Intuition

Heap sort treats the array as a binary tree stored level by level, with the children of `i` at `2i + 1` and `2i + 2`. A max-heap keeps every parent at least as large as its children, so the largest value is at index 0.

`siftDown` repairs a heap whose root is too small by swapping it with its larger child until the property holds. After a bottom-up build, repeatedly swapping the root with the last unsorted slot and sifting down grows a sorted tail.

On the canvas, watch the build bring the tallest bar to the front, then each round swap it to `end` and sift down.

## Pseudocode

```text
procedure HEAP-SORT(a)
  n ← length(a)
  for i from ⌊n / 2⌋ − 1 down to 0: SIFT-DOWN(a, i, n)
  for end from n − 1 down to 1
    swap a[0], a[end]
    SIFT-DOWN(a, 0, end)

procedure SIFT-DOWN(a, i, size)
  loop
    largest ← largest of i and its children below size
    if largest = i then return
    swap a[i], a[largest]; i ← largest
```

## Complexity

Each `siftDown` walks one root-to-leaf path: O(log n). Building the heap sifts `n/2` nodes, most near the leaves, totalling O(n). Extraction does `n − 1` swaps each followed by an O(log n) sift, which dominates: O(n log n) in every case for distinct keys: the shape is fixed, and with distinct values the n − 1 extractions cannot all stop early, so the sift work stays Θ(n log n). Space is O(1): the heap lives inside the array.

## When to use

- When a guaranteed O(n log n) bound and O(1) extra space are needed.
- As the introsort fallback when quick sort recursion grows deep.
- Prefer quick sort for average speed, or merge sort when stability matters.

## Pitfalls

- Sifting with the full length rather than `end` pulls sorted values back.
- Each child needs its own `< size` check.
- Heap sort is unstable: equal bars leapfrog during sift-downs.
