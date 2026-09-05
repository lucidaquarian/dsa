# How growth rates feel

## Intuition

Big-O says how the work grows with the input. It deliberately says nothing about how long anything takes — no seconds, no machine, no constant factor. That abstraction is what makes it portable, and it is also why the notation on its own rarely changes anyone's mind.

Put a machine behind it and the abstraction becomes a wait. At a billion steps a second, a linear pass over a million items is a millisecond. A quadratic one over the same million is about a quarter of an hour. A cubic one is thirty thousand years. The code is equally correct in all three cases.

Two things fall out of the table, and neither is obvious from the notation.

**Small inputs hide everything.** At n = 10 every row finishes instantly, exponential included. Anything tested only on small inputs looks fine; the difference between the rows is invisible exactly where most testing happens.

**The gaps are not gradual, they are cliffs.** Each column multiplies n by ten. Linear time follows along, multiplying by ten. Quadratic multiplies by a hundred, cubic by a thousand. Exponential does not multiply by anything — it simply stops being a number you can write down. Choosing between O(n²) and O(n log n) is not a tuning decision; it decides which column of the table you can still afford to be in.

That is the practical content of asymptotic analysis. Ω is the matching lower bound and Θ is both at once, but the working question is almost always the same one: which of these rows am I on, and how big does n get?

## Pseudocode

```text
for each growth rate f
  for each size n
    steps ← f(n)
    cell  ← human_time(steps / steps_per_second)
```

## Complexity

The table itself is O(1) — six rows by six columns, fixed. Its subject is everyone else's complexity.

## When to use

Before optimising a constant factor, to check whether you are on the wrong row entirely. A 2× speed-up on a quadratic algorithm buys almost nothing that changing the order would not buy a thousand times over.

## Pitfalls

Reading Big-O as a running time rather than a growth rate. Assuming the constant factor never matters — at small n it often dominates. And benchmarking only on inputs small enough that every row still looks the same.
