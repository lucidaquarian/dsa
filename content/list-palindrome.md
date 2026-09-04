# Is the list a palindrome?

## Intuition

Checking a palindrome means comparing the first item with the last, the second with the second-last, and so on. An array does that with two indices. A linked list has no way to move backwards, so the second half has to be made walkable in the forward direction before the comparison can start.

Copying the values into an array works, in O(n) space. The interesting version spends nothing. Find the middle with the slow-and-fast pointer walk, reverse the links of the second half in place, then walk one pointer forward from the head and another forward from what used to be the tail. When they meet, every pair has been compared.

Reversing the back half feels like cheating and is not: it only rewrites `next` fields, and the half can be reversed again afterwards to leave the list as it was found. It is temporarily broken in two, which matters if anything else can see it meanwhile.

A mismatch ends the walk immediately: nothing further can be learned once one pair disagrees. A palindrome is the only case that runs to the end, so the true answer is the expensive one.

## Pseudocode

```text
procedure IS_PALINDROME(head)
  slow ← head; fast ← head
  while fast.next ≠ null and fast.next.next ≠ null
    slow ← slow.next; fast ← fast.next.next  // slow stops before the middle
  back ← REVERSE(slow.next)                  // second half, now running backwards
  slow.next ← null
  front ← head
  while back ≠ null
    if front.value ≠ back.value then return false
    front ← front.next; back ← back.next
  return true
```

## Complexity

O(n) time — half a pass to find the middle, half a pass to reverse, half a pass to compare — and O(1) space, since the reversal happens in the nodes rather than in a copy. The recursive version that compares as the stack unwinds costs O(n) space.

## When to use

Whenever a palindrome check must run on a list under a space bound, and as the standard demonstration that reversal and the two-pointer middle compose into something neither does alone.

## Pitfalls

An odd-length list has a middle node belonging to neither half; leaving it in the front half and stopping when the back half runs out handles it without a special case. Forgetting to restore the reversal leaves a caller holding a list that ends halfway. The loop must stop on the shorter half, or an odd list compares the middle against itself.
