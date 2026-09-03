# Delete

## Intuition

Deleting from a singly linked list removes the first node holding a given value by unlinking it: the node before it is made to point past it. Nodes cannot see backwards, so the walk must remember the previous node.

The idea is two cursors moving together. `cur` searches for the value while `prev` trails one step behind. On a match, `prev.next` is redirected to `cur.next` and the node drops out of the chain. Two special cases follow naturally: if `prev` is still `null` the match was the head, so `head` moves forward; if the removed node was `tail`, `tail` steps back to `prev`.

On the canvas, watch the two highlights advance in lockstep, then the predecessor's arrow jump over the matched node. Without a match the walk reaches `null` and returns `false`.

## Pseudocode

```text
procedure REMOVE(list, value)
  prev ← null, cur ← list.head
  while cur ≠ null and cur.value ≠ value
    prev ← cur
    cur ← cur.next
  if cur = null then return false
  if prev = null then list.head ← cur.next
  else prev.next ← cur.next
  if list.tail = cur then list.tail ← prev
  return true
```

## Complexity

Cost is the length of the search walk plus a constant number of pointer updates. When the head holds the value the loop never advances: O(1) best case. When the value is absent or at the tail, all `n` nodes are inspected: O(n) worst case, with a random position averaging O(n). Unlinking itself is always constant. Space is O(1) for the two cursors.

## When to use

- Removing an element whose predecessor is known or cheap to find, where an array would shift O(n) elements.
- Lists consumed from the front, as in a queue.
- Deleting by value in small lists, or after a search that already located the node.
- Reach for a doubly linked list when deletion by node reference must be O(1) without a walk.

## Pitfalls

- Forgetting to update `tail` when the last node goes leaves it dangling, so the next tail insertion is lost.
- Writing `prev.next` without the `prev = null` case crashes when deleting the head.
- Only the first occurrence is removed; the canvas shows later duplicates untouched.
- Removing the only node must clear both `head` and `tail`; here that works because `prev` is `null`.
