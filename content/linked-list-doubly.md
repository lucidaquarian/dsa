# Doubly linked list

## Intuition

A singly linked list can only be read forwards, and that shows up in an awkward place: to remove a node you must first find the node pointing at it. You may already hold the node you want gone — an iterator handed it over, or a hash map mapped a key straight to it — and unlinking it still costs a walk from the head, because the node has no idea what came before.

A doubly linked list spends one extra pointer per node to fix this. Each node knows both its successor and its predecessor. Removal then becomes two assignments with no search: point the predecessor past the node, point the successor back past it. Both ends of the gap are already in hand.

The same pointer makes the list readable in reverse, which a singly linked list cannot do at any sensible price: walking backwards there means restarting from the head every step, turning one traversal into O(n²).

The cost is real. Every node is larger, so fewer fit in cache, and every operation that changes the structure has two links to keep consistent rather than one. A bug leaving `next` and `prev` disagreeing produces a list that reads correctly one way and is corrupt the other, which is unpleasant to debug.

## Pseudocode

```text
procedure DELETE(list, node)                 // node already in hand
  if node.prev ≠ null then node.prev.next ← node.next
  else list.head ← node.next                 // it was the head
  if node.next ≠ null then node.next.prev ← node.prev
  else list.tail ← node.prev                 // it was the tail

procedure WALK_BACKWARDS(list)
  n ← list.tail
  while n ≠ null
    visit(n); n ← n.prev
```

## Complexity

Deletion given the node is O(1), against O(n) for a singly linked list that must find the predecessor. Traversal in either direction is O(n). Space is O(n) with a larger constant: one extra pointer per node, so roughly 50% more overhead on a node holding a single word.

## When to use

LRU caches, where a hash map hands you the node and it must be unlinked at once; browser history and undo stacks, which are read both ways; and the standard-library deques of most languages, which are doubly linked for these reasons.

## Pitfalls

Update both directions or neither. The head and tail cases are where this goes wrong: one neighbour is null, and the assignment that would have fixed the other end is the one skipped. Deleting the only node must clear head and tail together.
