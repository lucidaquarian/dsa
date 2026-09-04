# Floyd's cycle detection

## Intuition

Does a linked list loop back on itself? The obvious answer keeps a set of every node seen and stops when one repeats. It works and costs O(n) memory, which is the problem — you usually want this when something has gone wrong in a structure too large to copy.

Floyd's method uses two pointers and nothing else. One moves a node at a time, the other two. If the list ends, the fast pointer falls off it. If it loops, the fast pointer cannot escape, and since it gains a node every step it must land on the slow one. A tortoise and a hare on a circular track.

Then comes the part that looks like a trick and is not. Reset one pointer to the head, leave the other where they met, and move **both one step at a time**. They meet again exactly at the entrance to the loop.

Why: let the head sit *a* nodes from the entrance and the loop be *c* long. At the meeting, slow has walked *a + b* and fast *2(a + b)*, and the difference is a whole number of laps. That gives *a ≡ (c − b) mod c* — the distance from the head to the entrance equals the distance from the meeting point round to it.

## Pseudocode

```text
procedure FIND-CYCLE-START(head)
  slow ← head; fast ← head
  while fast ≠ null and fast.next ≠ null
    slow ← slow.next; fast ← fast.next.next
    if slow = fast then                     // they met: there is a cycle
      at ← head
      while at ≠ slow                       // both one step at a time now
        at ← at.next; slow ← slow.next
      return at                             // they meet at the entrance
  return null                               // fast ran off the end
```

## Complexity

O(n) time — the meeting happens within a lap of entering the loop — and O(1) space, which is the point. The set-based version is also O(n) time but O(n) space.

## When to use

Detecting corrupted or accidentally circular lists, finding cycles in functional graphs such as `x → f(x)`, and cycle-finding in pseudorandom sequences. The same idea drives Pollard's rho for integer factorisation.

## Pitfalls

The loop condition must check both `fast` and `fast.next`. Starting the pointers on different nodes breaks the arithmetic that makes the second phase work. And detecting a cycle and finding its start are two different questions — the first phase alone answers only the first.
