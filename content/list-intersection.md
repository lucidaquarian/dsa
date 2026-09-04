# Where two lists join

## Intuition

Two lists can share a tail: at some node they become the same nodes, not merely nodes holding equal values. Finding that junction is easy with a set of visited addresses, or with two passes that measure both lengths and advance the longer list by the difference before walking side by side. Both cost more than necessary.

The two-pointer version costs nothing extra and looks like sleight of hand. Start a pointer at each head. Step both forward one node at a time; whenever a pointer falls off the end, restart it at the head of the *other* list. If the lists join, the pointers meet at the junction.

The reason is arithmetic. Say the lists have unshared prefixes of length a and b and a shared tail of length c. A pointer that starts on the first list and switches once has travelled a + c + b nodes when it reaches the junction the second time; the other has travelled b + c + a. Those are the same number, so the pointers arrive together. The switch is what equalises two unequal walks without ever measuring either.

If the lists do not join, both pointers reach null on the same step — after a + b + 1 moves each — and null equals null, so the loop ends on its own with the right answer. No separate case is needed.

## Pseudocode

```text
procedure INTERSECTION(a, b)
  p ← a; q ← b
  while p ≠ q                                // identity, not value
    p ← if p = null then b else p.next       // at the end, switch lists
    q ← if q = null then a else q.next
  return p                                   // the junction, or null
```

## Complexity

O(n + m) time — each pointer covers both lists once and no more — and O(1) space. The set-based version costs O(n) space; the length-difference version matches on both counts but takes three passes.

## When to use

Detecting shared suffixes in structures built by splicing rather than copying: interned string tails, version chains, or any pool where nodes are reused rather than duplicated.

## Pitfalls

The comparison must be identity, not value — two lists of equal numbers do not intersect. Switching a pointer more than once loops forever, so the switch has to be conditional on being at null rather than counted. And restarting a pointer on its own list instead of the other one breaks the equalising argument entirely.
