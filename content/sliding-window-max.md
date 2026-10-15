# Sliding window maximum

## Intuition

Report the largest value in every window of k consecutive values. Rescanning each window costs O(nk) and repeats nearly all its work, since consecutive windows overlap in all but two positions.

The saving comes from noticing which values are finished. If a value has a larger one *after* it, it can never be the answer again: any window still containing the smaller also contains the larger. So discard it the moment that larger value arrives.

The survivors are then necessarily decreasing from front to back — a consequence of the rule, not something imposed — so the front is always the largest value still in the window, readable without a scan.

Two things remove a value, and they are worth keeping apart. One is dropped from the *back* when something at least as large arrives, because it is finished. One leaves the *front* when the window slides past it — nothing to do with its size, and the only reason a maximum is ever discarded. Both ends move, which is why this wants a deque rather than a stack.

The deque holds indices, not values, because the expiry test is about position. And "at least as large" rather than "strictly larger" is right for equal values: the older copy expires first anyway, so dropping it at once keeps the deque smaller without changing an answer.

## Pseudocode

```text
procedure WINDOW_MAXIMA(a, k)
  out ← [], deque ← empty        // indices, values decreasing front to back
  for i in 0 … n−1
    if deque.front = i − k then deque.popFront()      // slid out of range
    while deque not empty and a[deque.back] ≤ a[i]
      deque.popBack()                                 // smaller and older
    deque.pushBack(i)
    if i ≥ k − 1 then out.append(a[deque.front])
  return out
```

## Complexity

O(n) time: each index enters the deque once and leaves at most once, whatever k is. O(k) space. Rescanning is O(nk); a heap of the window is O(n log k) and needs lazy deletion to handle expiry.

## When to use

Streaming maxima or minima over a fixed window — moving statistics, rate limiting, audio envelope following — and in dynamic programming where a transition takes the best of a bounded range of earlier states.

## Pitfalls

Storing values rather than indices makes expiry impossible to detect. Checking expiry after the eviction loop rather than before can drop the wrong element. And the first k − 1 positions have no complete window and must produce no answer; an off-by-one there shifts every result.
