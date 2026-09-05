# Greedy graph colouring

## Intuition

Give every node a colour so that no edge joins two nodes of the same colour. The greedy rule is the obvious one: take the nodes in some order, and give each the smallest colour none of its neighbours already has.

What makes this worth more than a shrug is the bound it comes with. A node with *d* neighbours can be blocked from at most *d* colours, so colour *d* + 1 is always available. Greedy therefore never uses more than Δ + 1 colours, where Δ is the largest degree in the graph — and it gets there in one pass, without ever reconsidering.

The bound is tight in both directions of disappointment. A complete graph on *n* nodes genuinely needs *n* colours, so Δ + 1 is exactly right there. But greedy is not optimal in general, and the culprit is the order. Colour a graph a0, b0, a1, b1 and you may use two colours per pair; colour the same graph a0, a1, b0, b1 and two colours cover the whole thing. The edges did not change — only the order in which the nodes were asked.

That sensitivity is why the heuristics exist: largest-degree-first, smallest-degree-last, saturation-based. All of them are still greedy, still one pass, and still not guaranteed optimal — because finding the true minimum, the *chromatic number*, is NP-hard.

So read the result honestly: it is a valid colouring, produced quickly, using a number of colours that is at most Δ + 1 and at least the true minimum. Where it falls between those is a matter of luck and ordering.

## Pseudocode

```text
for each node u in some order
  taken ← { colour[v] : v adjacent to u, already coloured }
  c ← smallest non-negative integer not in taken
  colour[u] ← c
```

## Complexity

O(V + E) time — each node once, each edge twice while gathering neighbours' colours. O(V) space for the assignment.

## When to use

Register allocation, scheduling with conflicts, frequency assignment — anywhere a quick, valid separation is worth more than a minimal one. Also as an upper bound before spending real effort on the exact answer.

## Pitfalls

Reporting the colour count as if it were the chromatic number. Assuming the same graph always yields the same count — it depends entirely on the order. And forgetting that a self-loop makes a proper colouring impossible: a node cannot differ from itself.
