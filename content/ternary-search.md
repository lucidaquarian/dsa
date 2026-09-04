# Ternary search on a unimodal sequence

## Intuition

These values rise to a single peak and then fall. Nothing is sorted, so binary search has nothing to work with: one value tells you it is large or small, not which side the peak is on.

Two probes do. Split the range into thirds at m₁ and m₂. If a[m₁] is *below* a[m₂], the sequence is still climbing there, so the peak cannot be at or before m₁ and the left third goes. If it is not below, the sequence has already turned by m₂, so the peak is left of it and the right third goes.

That is the whole method: one comparison discards a third of what remains. Repeat until two or three values are left, then look at them.

Why thirds rather than halves? A single probe carries no direction here — the comparison points the way, and that needs two probes. Two probes to remove a third is worse than one to remove a half, so this is slower than binary search by a constant factor. It applies where binary search cannot apply at all.

The sequence must be strictly unimodal. A plateau breaks the argument: two equal probes could sit either side of a flat peak, and the comparison stops saying which third is safe to discard.

## Pseudocode

```text
procedure PEAK(a)
  lo ← 0; hi ← length(a) − 1
  while hi − lo > 2
    third ← ⌊(hi − lo) ÷ 3⌋
    m₁ ← lo + third; m₂ ← hi − third
    if a[m₁] < a[m₂] then lo ← m₁ + 1       // still rising: peak is right of m₁
    else hi ← m₂ − 1                        // already turned: peak is left of m₂
  return the largest of a[lo..hi]           // two or three left: just look
```

## Complexity

Each round keeps two thirds, so O(log n) rounds — base 3/2 rather than 2, with two comparisons per round. About 3.4× binary search's comparisons, for a problem binary search cannot solve.

## When to use

Maximising or minimising a unimodal function: peak finding in signals, the best value of a parameter with one optimum, the closest approach of two moving objects. On continuous ranges the same split works with a tolerance.

## Pitfalls

A flat top invalidates the discard rule. Ending the loop at the wrong point leaves the peak just outside the final window, so the scan at the end must cover the whole remaining range. And two peaks make the comparison meaningless.
