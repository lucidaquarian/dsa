# Min-stack

## Intuition

A stack that also reports its smallest value in constant time. Scanning answers in O(n), which is fine until the query happens as often as the pushes do.

Keeping the minimum in one variable almost works. Pushing is easy: compare and replace if smaller. Popping breaks it. Remove the value that *was* the minimum and nothing says what the new one is, so the only recourse is a scan — the cost the variable was meant to avoid.

The fix is to keep one minimum per value. Alongside the values runs a second stack of the same height, recording at each depth what the smallest value was when that depth was reached. Pushing writes the smaller of the new value and that stack's current top. Popping removes from both. Reporting reads its top and touches nothing else.

It works because the two stacks rise and fall together, so no record is overwritten while still needed. Popping recomputes nothing; it uncovers an answer worked out on the way in.

The cost is a second stack of the same height. It can be cut down: only push a minimum when the new value is less than or equal to the current one, and on popping, remove from the second stack only when the values match. Equality matters there — with strict inequality, duplicate minima pop the record too early and the structure starts lying.

## Pseudocode

```text
push(v)
  values.push(v)
  minima.push(minima.empty ? v : min(v, minima.top))

pop()
  minima.pop()
  return values.pop()

getMin()
  return minima.top            // no scan
```

## Complexity

O(1) for push, pop and getMin, all worst case rather than amortised. Space is O(n) extra in the plain form; the compressed variant is O(n) worst case but usually far less, and is O(1) extra when the input arrives in increasing order.

## When to use

Whenever a running extremum is queried often: sliding-window minima built from stacks, undo systems tracking a best-so-far, and as the standard demonstration that augmenting a structure turns a linear query constant.

## Pitfalls

The one-variable version passes every test whose minimum is never popped, which is most casual tests. In the compressed variant, using strict `<` instead of `≤` loses duplicate minima. And the two stacks must be modified together or not at all — a pop that misses one leaves the pairing skewed and every later answer wrong.
