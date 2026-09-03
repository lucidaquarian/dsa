# Reverse

## Intuition

Reversing a singly linked list makes every `next` pointer point the other way, so the last node becomes the head. Nothing is copied; the same nodes are rewired in place.

The idea is the three-pointer walk. `cur` is the node being flipped, `prev` is the already reversed portion behind it, and `next` saves the onward node before its link is overwritten. Each step points `cur.next` at `prev`, then shifts both cursors forward. Saving `next` first is essential, because flipping the pointer destroys the only path forward.

On the canvas, watch the reversed prefix grow from the left as each arrow flips, while `cur` and `next` move right through the remainder. The original head is recorded as the new `tail` before the loop, and the final `prev` becomes the new `head`.

## Pseudocode

```text
procedure REVERSE(list)
  prev ← null
  cur ← list.head
  list.tail ← cur
  while cur ≠ null
    next ← cur.next
    cur.next ← prev
    prev ← cur
    cur ← next
  list.head ← prev
```

## Complexity

The loop visits every node once and performs four constant-time assignments per visit, so time is O(n) regardless of contents. There is no early exit and no data-dependent branch, which is why best, average, and worst are identical. Space is O(1): three pointers are the whole working state, unlike the recursive variant, which uses O(n) stack.

## When to use

- Whenever the list must be consumed in the opposite order, for example after building it by prepending.
- As a building block for palindrome checks and sublist reversal problems.
- When the recursive version's stack is unacceptable.
- Reach for a doubly linked list or an array if traversal in both directions is frequent.

## Pitfalls

- Writing `cur.next ← prev` before saving `next` loses the rest of the list; the cursor would appear stuck.
- Forgetting to update `tail` leaves it pointing at the new head.
- Forgetting `list.head ← prev` leaves the head at what is now the last node.
- An empty list needs no special code: `prev` stays `null` and both ends become `null`.
