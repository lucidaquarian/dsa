# LRU cache

## Intuition

A fixed-size cache answers two questions on every operation, and no single structure answers both. Where is this key? A hash map knows in O(1), and knows nothing about order. Which entry has gone longest unused? A list in recency order knows in O(1), and cannot find a key without walking.

So use both, joined: the map stores not the value but the *node* holding it. A lookup lands directly on the right node, and because the list is doubly linked that node knows both neighbours, so it can be unlinked and pushed to the front with nobody searching. Every operation is a map lookup plus a fixed handful of pointer writes.

Eviction is then trivial: the least recently used entry is whatever sits at the tail, and the tail pointer is already there.

The rule that makes it *least recently used* rather than first-in-first-out is that a read counts as a use. A key present since the start but read constantly stays at the head, while a newer key that is then ignored drifts to the tail and goes first.

## Pseudocode

```text
get(key)
  node = map[key]
  if none: return miss
  moveToFront(node)              // reading is using
  return node.value

put(key, value)
  if key in map: overwrite, moveToFront, return
  if size == capacity
    victim = tail                // no scan: the pointer is already there
    remove victim from list and map
  push a new node on the front
```

## Complexity

O(1) worst case for `get` and `put`: one hash lookup, then unlink and push-front, touching at most four nodes — the moved node, its two old neighbours, and the old head. None of it depends on the capacity. Space is O(capacity): a map entry and a two-pointer node per resident key.

## When to use

Any bounded cache whose workload has temporal locality — page caches, memoisation with a budget, connection and buffer pools. It is the default policy because it costs O(1) and needs no tuning.

## Pitfalls

Singly linking the list quietly makes every move O(n), because unlinking needs the predecessor. Forgetting that a read is a use turns the policy into FIFO — still a working cache, and still passing any test that checks only returned values. And the map must be updated on eviction, or it hands out nodes no longer in the list.
