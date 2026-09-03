# Insert

## Intuition

Inserting into a singly linked list creates a node and splices it in by rewiring pointers; no existing node moves. The displayed code handles three positions, head, tail, and a numbered index, and maintains both `head` and `tail` so the end is reachable without a walk.

The idea is that a splice needs only the predecessor: set `node.next` to whatever followed it, then point the predecessor at the new node. Head insertion has no predecessor, so `head` itself changes. Tail insertion uses the stored `tail`. Index insertion walks `index − 1` steps from the head, stopping early if the list is shorter.

On the canvas, watch the new node appear detached, its `next` arrow attach first, and only then the predecessor's arrow redirect. Reversing those two steps would lose the rest of the list.

## Pseudocode

```text
procedure INSERT(list, value, position, index)
  node ← new Node(value)
  if position = head or list.head = null
    node.next ← list.head; list.head ← node
    if list.tail = null then list.tail ← node
    return
  if position = tail
    list.tail.next ← node; list.tail ← node
    return
  prev ← list.head
  for i from 1 to index − 1 while prev.next ≠ null
    prev ← prev.next
  node.next ← prev.next
  prev.next ← node
  if node.next = null then list.tail ← node
```

## Complexity

Head and tail insertion perform a constant number of pointer assignments: the O(1) best case. Index insertion walks to the predecessor, up to `n − 1` steps when the index is at or beyond the end, so the worst case is O(n) and a random index averages O(n). Space is O(1): one node is allocated and no auxiliary structure is needed.

## When to use

- Frequent insertion at the front or back, where a list beats an array's O(n) shifting.
- Building a queue or stack, where only the ends are touched.
- When nodes must keep stable identity or be spliced between structures.
- Reach for an array when insertions are mostly by index; the walk removes the advantage.

## Pitfalls

- Assigning `prev.next ← node` before `node.next ← prev.next` orphans the rest of the list.
- Forgetting to update `tail` after inserting at the last index breaks later tail insertions.
- An oversized index is clamped to the end rather than rejected; the canvas shows the walk stopping at the last node.
- Index 0 with `position = 'index'` inserts after the head; use `'head'` to insert before it.
