# Rod cutting

## Intuition

A rod of length `n` can be sold whole or sawn into pieces, and a price list says what a piece of each length fetches. Maximise the takings.

The number of ways to cut a rod of length `n` is `2^(n-1)` — every internal position is a yes-or-no — so enumeration is hopeless. But every plan, whatever it looks like, begins by cutting off a *first* piece. Fix that piece at length `p` and the rest of the plan is the best plan for a rod of length `n - p`, a question already answered. So the best takings for length `n` are the largest of `price[p] + best[n - p]` over every `p` that fits.

Nothing stops a length being reused: cut off a 3 and the remaining rod may use another 3. That is what makes this *unbounded*, and why the table is one-dimensional — there is no "items used so far" axis to carry.

The page fills a second row recording which first piece won at each length. One number per length replays the entire plan afterwards: read the winning piece, subtract it, look up the remainder.

## Pseudocode

```text
procedure ROD-CUTTING(price, n)
  best[0] := 0; cut[0] := 0
  for len := 1 to n do
    best[len] := 0
    for p := 1 to min(len, length(price)) do
      if price[p] + best[len - p] > best[len] then
        best[len] := price[p] + best[len - p]
        cut[len]  := p
  pieces := []
  while len > 0 do
    append cut[len] to pieces; len := len - cut[len]
  return best[n]
```

## Complexity

The outer loop runs `n` times and the inner loop tries at most `k` first pieces, where `k` is how many prices are listed, so time is `O(n·k)`, or `O(n²)` when a price is listed for every length. Space is `O(n)` for the two rows.

## When to use

Unbounded choice with an additive objective: making change with unlimited coins, unbounded knapsack. If each length may be used at most once, this table is wrong and 0/1 knapsack is the right shape.

## Pitfalls

Off-by-one in the price index: `price[p]` here means a piece of length `p`, so a zero-based array wants `price[p - 1]`. Seeding `best[len]` with the whole-rod price rather than 0 quietly excludes shorter plans, and skipping the `cut` row leaves a value with no way to recover the plan behind it.
