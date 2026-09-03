# Traverse

## Intuition

Traversal is the fundamental operation on a singly linked list: start at `head` and follow each `next` pointer until reaching `null`. Nothing else is possible without it, because the only route to the third node is through the second.

The idea is a single cursor `cur` pointing at the node under examination. Each iteration records the node's value, then advances by reading `next`. When `cur` becomes `null` every node has been visited and the collected values are returned in list order.

On the canvas, watch the cursor highlight move one node right per step while the output array grows by one value. An empty list produces empty output immediately, since `head` is already `null`.

## Pseudocode

```text
procedure TRAVERSE(head)
  out ← empty list
  cur ← head
  while cur ≠ null
    append cur.value to out
    cur ← cur.next
  return out
```

## Complexity

Every node is visited exactly once with constant work per visit: read a value, append it, follow a pointer. Time is O(n) in every case; there is no early exit because the goal is to see all nodes, so best, average, and worst coincide. Working space is O(1), just the cursor; the returned array is the result rather than auxiliary memory.

## When to use

- Whenever every element must be processed in order: printing, summing, counting, or copying into an array.
- As the skeleton for search, delete, and reverse, which are variations on this loop.
- When memory is tight, since one pointer is the whole working state.
- Reach for an array when random access by index is frequent; a list must walk to position `i` each time.

## Pitfalls

- Advancing `cur` before reading the value skips the first node or reads from `null`.
- A cycle makes the loop run forever; the cursor would circle without reaching a terminating `null`.
- Testing `cur.next ≠ null` instead of `cur ≠ null` misses the last node and fails on an empty list.
- Inserting after `cur` during traversal can visit nodes twice.
