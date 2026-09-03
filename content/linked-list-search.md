# Search

## Intuition

Searching a singly linked list means walking from `head` node by node until a value matches or the list ends. Nodes are reachable only through `next` pointers, so there is no way to jump ahead: every candidate before the match must be visited.

The idea extends traversal with a counter. The cursor `cur` moves forward while `index` counts nodes passed, so a match can report a position rather than a bare yes. Reaching `null` means the value is absent and `−1` is returned.

On the canvas, watch the cursor step right while the counter increments in step. The first node whose value equals the target lights up and the search stops, so duplicates further along are never examined.

## Pseudocode

```text
procedure SEARCH(head, target)
  index ← 0
  cur ← head
  while cur ≠ null
    if cur.value = target then return index
    cur ← cur.next
    index ← index + 1
  return −1
```

## Complexity

Each iteration compares one value and follows one pointer, so cost equals the number of nodes visited. A target at the head costs one comparison: O(1) best case. An absent target, or one at the tail, visits all `n` nodes: O(n) worst case, and a random position averages about `n/2` visits, still O(n). Space is O(1), holding the cursor and the counter.

## When to use

- Finding whether a value exists, or its position, in a small or unsorted list.
- Locating the node to delete or the insertion point before a mutation.
- Lists short enough that a walk is cheaper than maintaining an index structure.
- Reach for a hash map for frequent membership queries, or a sorted array with binary search for static data.

## Pitfalls

- Sorted order does not help: binary search needs random access, so the walk is still linear.
- Incrementing `index` before the comparison reports positions off by one.
- An empty list must return `−1` immediately; reading `head.value` without the null check crashes.
- Only the first occurrence is reported; counting duplicates needs a full walk.
