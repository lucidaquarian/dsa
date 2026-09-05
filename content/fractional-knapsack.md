# Fractional knapsack

## Intuition

A bag holds a fixed weight; each item has a weight and a value; and — this is the whole difference from the 0/1 version — items can be cut. Take half an item and you get half its value.

Once cutting is allowed, an item's identity stops mattering. What is being bought is *weight*, and the only question about a unit of weight is how much value it carries. So sort by value per unit of weight, fill with the best rate until it runs out, then the next, and cut the last item to fit the bag exactly.

The proof is a short exchange argument. Suppose another load beats this one. Then it holds a unit of weight at a worse rate than something the greedy load left behind — otherwise it *is* the greedy load. Swap that unit for the better one and the value rises or stays level. Repeat, and any rival turns into the greedy load without ever losing value, so none beats it.

Every step of that uses divisibility. In 0/1 knapsack the swap is unavailable: the better item might not fit at all, and the same rule can be arbitrarily bad, one heavy item at a slightly better rate crowding out several worth more together. That problem needs a table; what a sort settles here is NP-hard there.

## Pseudocode

```text
procedure FRACTIONAL(items, capacity)
  sort items by value / weight, descending
  taken ← 0
  for item in items
    if item.weight ≤ capacity
      taken ← taken + item.value           // the whole item fits
      capacity ← capacity − item.weight
    else
      taken ← taken + item.value × capacity / item.weight   // fill the rest
      break
  return taken
```

## Complexity

O(n log n), all of it in the sort — the fill is a single pass. O(1) extra space beyond the sort. If only the value is wanted and not the load, a quickselect-style partition around the median rate finds it in O(n).

## When to use

Divisible goods: fuel, ore, bandwidth, time slices. Also as a relaxation of the 0/1 problem: the fractional answer bounds the integral one from above, and that bound is what branch-and-bound prunes with.

## Pitfalls

Sorting by value, or by weight, rather than by their ratio is the classic error, and it looks plausible on inputs where the orders agree. Integer division silently truncates the fraction. And using this on indivisible items gives a confident wrong answer rather than a failure.
