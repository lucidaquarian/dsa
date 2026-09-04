# Top k with a heap

## Intuition

The k largest values out of n. Sorting answers it in O(n log n), but answers a bigger question than was asked: the order of the other n − k values is computed and thrown away.

Keep a min-heap of only the k best seen so far. Its root is the *weakest* of them, which sounds backwards until you see what it buys: a new value need only beat that one to belong, and if it cannot beat the weakest it cannot beat any. One comparison decides, and most values are dismissed by it.

So the heap is a min-heap even though the question is about maxima. That inversion is the whole idea. A max-heap of the k largest would put the strongest on top, and the strongest is exactly the value you never need to look at.

The heap never grows past k, bounding both the memory and the cost of each operation. That matters most when n is enormous or arrives as a stream: the values need never all be held, and nothing is re-read.

For k close to n the saving disappears: a heap of nearly everything is no better than sorting. Quickselect finds the k-th largest in O(n) average and is right when all the data is in hand; the heap wins when it is not.

## Pseudocode

```text
procedure TOP_K(values, k)
  heap ← empty min-heap
  for v in values
    if heap.size < k
      heap.insert(v)
    else if v > heap.peek()      // beats the weakest kept
      heap.extractMin()
      heap.insert(v)
    // else v cannot beat any of them; drop it
  return heap.values
```

## Complexity

O(n log k) time: each value costs one comparison and at worst an extract and an insert on a heap of size k. O(k) space. Sorting is O(n log n) and O(n) space; quickselect is O(n) average but needs the whole array.

## When to use

Streams and very large inputs — top errors from a log, nearest k points, most frequent items when paired with a count. Also whenever k is small and fixed while n is not.

## Pitfalls

Reaching for a max-heap is the instinctive mistake and inverts the test that makes this cheap. Comparing with `≥` rather than `>` does needless work on ties without changing the answer. And the heap holds the k largest but not in order — reading it out sorted costs another O(k log k), which is usually fine but is not free.
