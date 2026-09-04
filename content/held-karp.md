# Travelling salesman (Held-Karp)

## Intuition

Visit every city once and come back, as cheaply as possible. There are (n−1)!/2 distinct tours, so eleven cities is already nearly two million, and checking them one by one is hopeless long before the problem gets interesting.

Held-Karp asks a better question: halfway through a tour, what matters about the past? Not the order the cities came in — only *which* have been visited and *where you are now*. Two partial routes covering the same set and ending in the same place are interchangeable: whatever completes one completes the other, at the same price. So keep only the cheaper.

That gives one entry per (set, last city) pair, each built from entries for the same set minus its last city. Working through the sets in size order fills the table with every subproblem solved once. The answer is the cheapest full set, plus the step home.

It is still exponential, but 2ⁿ·n² is a different universe from n!. On the canvas the table's rows are the sets and its columns the city arrived at; watch them fill in blocks as the sets grow.

## Pseudocode

```text
procedure HELD-KARP(cost, n)
  best[{j}][j] ← cost[0][j]                     for every city j
  for size from 2 to n − 1
    for each set of that many cities, not containing the start
      for each city last in the set
        best[set][last] ← min over via in set−last of
                            best[set − last][via] + cost[via][last]
  return min over last of best[all][last] + cost[last][0]
```

## Complexity

O(2ⁿ·n²): 2ⁿ sets, n choices of last city, and n predecessors scanned per entry. Space is O(2ⁿ·n), which bites first — about twenty cities is the practical ceiling.

## When to use

- Exact answers on small instances, or as the truth to measure a heuristic against.
- Any "visit all of these, order matters" problem: job sequencing with changeover costs, drilling routes.
- Beyond twenty or so cities, use a heuristic — nearest neighbour, 2-opt, Christofides — and accept an answer that is merely good.

## Pitfalls

- The state is a *set*, not a sequence. Storing the order visited puts you back at n! and defeats the whole method.
- Sets must be filled in size order, or an entry gets built from one that is not yet known.
- The start city is fixed on purpose: every tour is a cycle, so choosing where to cut it costs nothing and divides the work by n.
