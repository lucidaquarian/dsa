# Closest pair of points

## Intuition

Given *n* points, which two are nearest? Checking every pair costs *n*(*n*−1)/2 measurements, and that is the number to beat.

Sort the points by x once, then cut the set in half with a vertical line. Solve the left half, solve the right half, and take the better of the two answers; call that distance *d*. The only pairs still unaccounted for are those with one point on each side, and any such pair closer than *d* must have both of its points within *d* of the line — otherwise the x gap alone already exceeds *d*. So the whole plane collapses to a strip of width 2*d* around the line.

The strip is the trick. Sort its points by y and, for each one, look only at the points above it whose y differs by less than *d*. There can never be many: a *d*-by-2*d* rectangle cannot hold more than a handful of points that are all at least *d* apart from each other, which they are, since each half is already solved. Seven is the usual bound. So the strip costs linear time, not quadratic.

## Pseudocode

```text
sort points by x
recurse(p):
  if |p| ≤ 3: return the best of the three pairs
  mid ← |p| / 2;  line ← p[mid].x
  best ← closer(recurse(left half), recurse(right half))
  d ← best.distance
  strip ← points of p within d of line, sorted by y
  for i in strip, for j > i while strip[j].y − strip[i].y < d
    best ← closer(best, (strip[i], strip[j]))
  return best
```

## Complexity

One sort by x up front, O(*n* log *n*). Each call then filters the strip and sorts it by y
again, so T(*n*) = 2T(*n*/2) + O(*n* log *n*), which is O(*n* log² *n*) — O(*n* log *n*) at
best, where every strip holds only a few points. Space is O(*n*).

## When to use

When *n* is large enough that *n*² measurements hurt. Below a few dozen points the brute-force scan is faster and simpler.

## Pitfalls

Re-sorting the strip by y at every call turns the recurrence into O(*n* log² *n*); merging the sorted halves instead keeps it linear. Comparing all pairs within the strip, rather than stopping as soon as the y gap reaches *d*, quietly restores the quadratic behaviour on clustered input. And the strip must be searched even when it looks empty — the answer often lives there.
