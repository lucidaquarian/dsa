# Indexed priority queue (decrease-key)

## Intuition

A heap answers one question well: which item has the smallest key? It cannot answer "where is item 7?", since nothing in it is organised by identity. So lowering one item's priority — what Dijkstra and Prim do on nearly every edge — means scanning the whole heap: O(n), exactly the cost the heap was chosen to avoid.

The fix is a second array running the other way. The heap says which item is in each slot; the index says which slot holds each item. They are inverses, so a decrease-key becomes a lookup rather than a search: read the slot, write the smaller key, sift.

Only sifting upwards is ever needed. Lowering a key can violate the heap property against the parent but never a child, since every child was already larger. One pass settles it.

The discipline this demands is that **every swap must move the index too**. A swap that forgets it leaves a stale entry, and nothing about the heap looks wrong afterwards — it is still perfectly valid. The damage shows up later, when a lookup goes to the wrong slot and modifies the wrong item. That is why the swap is usually the only place allowed to touch either array.

## Pseudocode

```text
heap[slot] = item     // the heap, ordered by key
where[item] = slot    // the inverse; −1 when absent

procedure DECREASE_KEY(item, key)
  i ← where[item]              // no scan
  keys[item] ← key
  SIFT_UP(i)                  // a lower key can only rise

procedure SWAP(i, j)
  where[heap[i]] ← j          // the index moves with the values
  where[heap[j]] ← i
  exchange heap[i], heap[j]
```

## Complexity

Decrease-key is O(log n) instead of O(n); insert, extract-min and the lookup are unchanged. Space is one extra integer per item. In Dijkstra this gives O((V + E) log V); without an index the usual workaround is to insert duplicates and skip stale ones, trading memory for it.

## When to use

Dijkstra, Prim and A*; schedulers where a queued job's priority can change; event simulations where a pending event can be brought forward.

## Pitfalls

A swap that forgets the index is the defining bug and leaves the heap valid, so it survives any test checking only the heap property — check the two arrays are inverses instead. Items not in the queue need a distinct marker, not slot 0. And decrease-key must refuse an increase: raising a key needs a sift *down*, and the wrong one corrupts the order silently.
