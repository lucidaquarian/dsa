# Coin change: greedy against the table

## Intuition

To pay an amount in as few coins as possible, take the largest coin that fits and repeat. With the coins in most pockets this is not merely a decent heuristic but optimal, and it feels so obviously right that it is easy to mistake for a theorem.

It is not one. With coins of 1, 3 and 4, paying 6 goes 4, 1, 1: three coins, where 3 and 3 pays with two. Taking the 4 left a remainder of 2, which those coins can only make from singles, while stepping *down* to a 3 leaves a remainder that pays itself off.

That is the shape of the failure in general. Greedy commits to the largest coin without knowing what remainder it leaves, and a system can be built where that remainder is expensive. Systems where the rule always works are called canonical, and deciding whether a given one is canonical is a real computation — not something to eyeball.

The table has no such problem. For every amount from 1 upward it asks which coin taken last gives the best total, building on answers already settled. That costs O(n × amount) rather than O(n log n), and is right for every system.

So the page is not really about coin change. It is about the difference between a rule that is *usually* right and one that is *provably* right, which testing a few inputs cannot tell apart.

## Pseudocode

```text
procedure GREEDY-CHANGE(coins, amount)
  picked ← empty
  for coin in coins sorted descending
    while coin ≤ amount
      picked.push(coin)
      amount ← amount − coin
  return amount = 0 ? picked : "stuck"
```

## Complexity

O(n log n) for the sort plus a pass per coin, and O(1) space. That speed is the whole argument for the rule: the table costs O(n × amount) in both time and space, and for large amounts the difference is real.

## When to use

When the system is known to be canonical — every circulating currency is — and amounts are large enough that a table is expensive. For arbitrary denominations, use the table.

## Pitfalls

Greedy can get stuck outright, not merely pay too much: without a 1-coin it may reach a remainder nothing divides, and "impossible" is then wrong whenever the table would have found a way. Testing on familiar coin systems proves nothing, since those are the canonical ones. And sorting ascending by mistake still returns an answer.
