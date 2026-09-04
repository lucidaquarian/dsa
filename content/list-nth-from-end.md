# Nth node from the end

## Intuition

Counting back from the end of a linked list means knowing where the end is, and the only way to learn that is to walk there. The obvious solution walks twice: once to count the nodes, then again to stop at length − n.

A gap does it in one. Send one pointer n nodes ahead, then move both together. The leader falls off the end while the follower is still n nodes short of it — which is exactly the node wanted. The distance between them never changes, so the follower's position is defined entirely by where the leader is.

This is the middle-of-a-list problem with the ratio replaced by an offset. There, different *speeds* convert distance into a fraction; here, the same speed at a fixed *distance* converts the end of the list into a position measured from it. Both turn a question about the whole list into one a single forward pass can answer.

The case needing care is n larger than the list. Opening the gap then runs off the end early, and that must be refused — not answered with the head, which is what a missing check produces.

## Pseudocode

```text
procedure NTH-FROM-END(head, n)
  lead ← head
  for i ← 1 to n
    if lead = null then return null         // the list is shorter than n
    lead ← lead.next
  trail ← head
  while lead ≠ null                         // then move both together
    lead ← lead.next
    trail ← trail.next
  return trail                              // lead fell off the end n ahead
```

## Complexity

One pass, O(n) time, O(1) space. The leader visits every node once and the follower length − n of them, so the work is under 2n and no length is stored.

## When to use

Removing the nth node from the end — the classic use, where the follower should stop one short so it can rewire — and any "relative to the end" query on a structure that only reads forwards. The same offset trick applies to streams of unknown length.

## Pitfalls

Failing to check for a list shorter than n returns the head instead of nothing. Off-by-one is endemic: n = 1 must give the last node, not the second to last. And to *delete* the nth from the end you want the node before it, so the gap opens to n + 1.
