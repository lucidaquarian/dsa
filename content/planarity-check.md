# Planarity: looking for an obstruction

## Intuition

A graph is planar if it can be drawn with no two edges crossing. Failing to find such a drawing
proves nothing, so the question is attacked from the other side: what does a planar graph forbid?

Euler's formula gives the first answer. In a connected plane drawing, V − E + F = 2, and every
face is bounded by at least three edges while every edge borders two faces, which forces
E ≤ 3V − 6. If the graph has no triangle, every face needs four edges and the limit tightens to
E ≤ 2V − 4. Too many edges, and no drawing can exist.

Kuratowski's theorem gives the complete answer: a graph is planar exactly when it contains no
subdivision of K5 or of K3,3. A subdivision is one of those graphs with extra points inserted
along its edges, so a first pass is to suppress every vertex of degree two — that undoes the
insertions — and then look for the two graphs themselves.

That is sound but incomplete, and worth seeing fail. A subdivision's branch paths may run through
vertices of higher degree, which suppression cannot expose.

## Pseudocode

```
if V >= 3 and E > 3V - 6: not planar
if V >= 3 and no triangle and E > 2V - 4: not planar
h = graph with every degree-two vertex suppressed
if h contains K5 or K3,3 as a subgraph: not planar
otherwise: no obstruction found, which is not a proof
```

## Complexity

The counting tests are O(V + E). The subgraph search tries every five nodes and every three
against three, O(V⁶) — usable only at the sizes on screen. Hopcroft and Tarjan's real planarity
test runs in O(V), and decides the question.

## When to use

As an argument, mostly: the edge bounds are one line and settle many graphs immediately, and they
are how sparsity results about planar graphs are proved.

## Pitfalls

The tighter bound needs the graph to be triangle-free; applying it otherwise rejects planar
graphs. Both bounds need simple graphs. And "no obstruction found" is not planarity — the Petersen
graph passes everything here and cannot be drawn flat.
