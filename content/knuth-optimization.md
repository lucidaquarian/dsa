# Knuth optimization

## Intuition

Interval DP fills a table of spans, and each cell tries every split inside it: dp[*i*][*j*] = min over *k* of dp[*i*][*k*] + dp[*k*+1][*j*], plus the cost of joining. That inner loop is what makes it cubic.

Knuth's observation is that the best split point moves *monotonically*. Write opt[*i*][*j*] for where the cheapest split of a span falls. Then

opt[*i*][*j*−1] ≤ opt[*i*][*j*] ≤ opt[*i*+1][*j*]

— the span one shorter on the left and the span one shorter on the right bracket it. Both are already in the table, so the inner loop can start at one and stop at the other.

This is not free. It holds when the join cost obeys the *quadrangle inequality*, w(*a*,*c*) + w(*b*,*d*) ≤ w(*a*,*d*) + w(*b*,*c*) for *a* ≤ *b* ≤ *c* ≤ *d*, and is monotone on nested intervals. A span total satisfies both, which is why merging piles and optimal binary search trees qualify.

The answers are identical either way. **Only the count changes**, which is why the splits the bound rules out are drawn in grey with a running tally beside the table: the greyed cells are the entire evidence that anything happened. At a size that fits on screen the saving is a factor of under two, and it is honest to say so. What changes with *n* is the shape — the windows along a diagonal telescope, so their total is O(*n*²) rather than O(*n*³).

## Pseudocode

```text
for len ← 2 to n
  for i ← 0 to n − len
    j ← i + len − 1
    for k ← opt[i][j−1] to min(opt[i+1][j], j−1)
      if dp[i][k] + dp[k+1][j] < best: best ← ...;  opt[i][j] ← k
    dp[i][j] ← best + w(i, j)
```

## Complexity

O(*n*²) time against O(*n*³), and O(*n*²) space for the two tables. The bound is amortised: one span may narrow nothing, but the widths along each diagonal sum to O(*n*).

## When to use

Interval DP whose join cost obeys the quadrangle inequality. Check it, or test the monotonicity of opt against a brute force on small inputs — a bound that does not hold gives wrong answers silently.

## Pitfalls

Clamping the window wrongly on the shortest spans, where opt[*i*+1][*j*] runs off the end. Breaking ties inconsistently: the theorem is about the *smallest* optimal split, so a `<` that becomes `<=` can move opt outside its own bracket.
