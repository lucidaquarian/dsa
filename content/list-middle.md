# Middle of a list

## Intuition

An array knows its own length, so its middle is arithmetic. A linked list does not. Finding the middle looks like it needs two passes: walk once to count the nodes, then walk again to the halfway point.

One pass is enough. Move one pointer a node at a time and another two at a time, starting both at the head. When the fast pointer reaches the end it has covered the whole list; the slow one, moving at half the speed, has covered exactly half of it. No counting, no second walk.

The trick is worth more than the single pass it saves. Sometimes the list cannot be walked twice — it is a stream, or the nodes are consumed as they are read — and sometimes the second walk is the expensive one because it is not in cache any more. Two pointers at different speeds turn "how far along is this?" into something answerable while moving forward.

An even-length list has two middles and this lands on the second, since the slow pointer takes one more step than half. Starting the fast pointer one node ahead lands on the first instead. Neither is more correct; the choice depends on what the answer is for. Splitting a list for merge sort wants the first, so the halves come out the right sizes.

## Pseudocode

```text
procedure MIDDLE(head)
  slow ← head; fast ← head
  while fast ≠ null and fast.next ≠ null
    slow ← slow.next                        // one step
    fast ← fast.next.next                   // two steps
  return slow                               // fast at the end, slow halfway
```

## Complexity

One pass, so O(n) time with about n/2 moves of the slow pointer, and O(1) space — two references and nothing else. The two-pass version is the same asymptotically and twice the work.

## When to use

Splitting a list in half for merge sort, finding a median position, or as the first half of a palindrome check. It is also the plainest example of the two-pointer idea that Floyd's cycle detection then builds on.

## Pitfalls

The loop condition needs both `fast ≠ null` and `fast.next ≠ null`, or an even-length list dereferences null. Checking them in the wrong order does the same. And be deliberate about which of the two middles you want, because both look right on odd-length examples.
