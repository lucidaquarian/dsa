# Insert

## Intuition

Inserting into a singly linked list creates a node and splices it in by rewiring pointers; no existing node moves. The displayed code handles head, tail, and a numbered index, and keeps `tail` so the end needs no walk.

A splice needs only the predecessor: set `node.next` to whatever followed it, then point the predecessor at the new node. Head insertion has no predecessor, so `head` itself changes. Index insertion walks `index − 1` steps, stopping early if the list is shorter.

On the canvas, watch the new node's `next` arrow attach before the predecessor's arrow redirects.

## Pseudocode

```text
procedure INSERT(list, value, position, index)
  node ← new Node(value)
  if position = head or list is empty
    node.next ← head; head ← node
    if tail = null then tail ← node
  else if position = tail
    tail.next ← node; tail ← node
  else
    prev ← head walked index − 1 steps, or the last node
    node.next ← prev.next; prev.next ← node
    if node.next = null then tail ← node
```

## Complexity

Head and tail insertion perform a constant number of pointer assignments: the O(1) best case. Index insertion walks to the predecessor, up to `n − 1` steps when the index is at or beyond the end: O(n) worst case, and a random index averages O(n). Space is O(1): one node is allocated.

## When to use

- Frequent insertion at either end, where an array would shift O(n) items.
- Building a queue or stack, which only touch the ends.
- Reach for an array when insertions are mostly by index.

## Pitfalls

- Assigning `prev.next ← node` before `node.next ← prev.next` orphans the tail.
- Forgetting to update `tail` after inserting at the end breaks tail insertion.
- An oversized index is clamped to the end, not rejected.
- Index 0 with `position = 'index'` inserts after the head.
