# Circular linked list

## Intuition

Take an ordinary linked list and, instead of ending the last node with null, point it back at the first. The list now has no end: following `next` goes round and round.

Losing the null costs something immediately: it was how traversal knew to stop. The replacement is to remember where you began and stop on returning to it, which means the test has to happen at the bottom of the loop rather than the top — checking first would stop before visiting anything, since you begin at the node you are looking for.

What the shape buys is that no node is special. In a list that ends, the head is privileged: reading starts there, and it is the only node reachable without a walk. In a circle every node sees the same structure, so "the beginning" is wherever your pointer happens to be. Rotating is therefore not an operation on the list at all — move the pointer and read again. Nothing is relinked.

That is why round-robin schedulers and ring buffers are built this way: a scheduler holding one pointer into a circle of tasks advances it for the next turn and wraps for free. It is also why a pointer to the last node beats one to the first — from the tail the head is one step away, so pushing at either end is O(1).

## Pseudocode

```text
procedure TRAVERSE(start)
  cur ← start
  repeat
    visit(cur)
    cur ← cur.next
  until cur = start                 // no null; stop on coming back round

procedure ROTATE(start, k)
  for i ← 1 to k
    start ← start.next
  return start                      // no link was changed
```

## Complexity

One trip round is O(n). Rotating by k is O(k) pointer moves and zero writes to the list. Space is O(1) beyond the nodes; a circular list stores no more than a singly linked one, since the final pointer holds a node instead of null.

## When to use

Round-robin scheduling, ring buffers, turn order in games, and any structure where the last element should lead back to the first without a special case at the boundary.

## Pitfalls

Every loop must have a stopping rule or it spins forever — including ones written by habit as `while cur ≠ null`, which is now never true. Printing and serialising need the same care. The Josephus problem is the classic exercise, and it is entirely about deleting from a circle without losing the pointer you stand on.
