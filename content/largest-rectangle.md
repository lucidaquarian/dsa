# Largest rectangle in a histogram

## Intuition

Bars of varying heights stand side by side; find the largest rectangle fitting inside. A rectangle is limited by its shortest bar, so turn the question round: for each bar, how wide can a rectangle be that it is shortest of?

Two barriers settle that width: the nearest shorter bar left and right. Between them this bar is the shortest, so its rectangle runs from just past the left barrier to just before the right. Finding both by looking outwards from every bar is O(n²) — the same waste as before.

The same monotonic stack removes it. Keep bars whose right barrier is unknown, and they are necessarily increasing: a taller bar behind a shorter one would already have been settled. When a new bar is shorter than the stack's top, that top has found its right barrier, and its left lies beneath it — both known at once, so it is measured and discarded.

The width is where this goes wrong. It is not the stack's depth, nor the run stacked together. It reaches from just past the left barrier to just before the current bar, counting everything between — including bars popped earlier in this step, which were taller, so the shorter bar genuinely spreads beneath them.

## Pseudocode

```text
procedure LARGEST(h)
  stack ← empty          // indices, heights increasing upwards
  best ← 0
  for i in 0 … n         // one past the end
    height ← (i = n) ? 0 : h[i]        // sentinel drains the stack
    while stack not empty and h[stack.top] ≥ height
      top ← stack.pop()
      left ← stack empty ? −1 : stack.top   // the other barrier
      best ← max(best, h[top] × (i − left − 1))
    stack.push(i)
  return best
```

## Complexity

O(n) time — each bar pushed and popped once — and O(n) space. Checking every span is O(n²), as is expanding outwards from each bar.

## When to use

Histogram problems, and the inner step of "largest rectangle of 1s in a binary matrix", treating each row as a histogram of the columns above.

## Pitfalls

The width. Using the stack's depth, or the distance to the popped index, undercounts and returns a smaller answer that still looks plausible. Popping on `>` rather than `≥` leaves equal heights unsettled against each other; the answer survives only because the last of the run measures the full width. Without the sentinel, every bar with nothing shorter to its right goes unmeasured.
