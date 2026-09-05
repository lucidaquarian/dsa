# What shape is this graph?

## Intuition

The names — tree, forest, DAG, bipartite, complete, sparse — are not decoration: each is a promise that unlocks a cheaper algorithm, and each can be checked by a walk.

**Connected** is one walk from anywhere. If it reaches every node, the graph is in one piece; otherwise it is several graphs drawn together, and an algorithm starting from one node will quietly ignore the rest. Direction is ignored here: an arrow you cannot follow backwards still joins its two nodes.

**Acyclic** needs two tests. Undirected, a cycle is an edge back to a node already on the current path — but you must skip the edge you arrived by, or every edge looks like a cycle of length two. Directed, it is an arrow back to a node whose walk has not yet finished; an arrow to one that *has* finished is a shortcut, not a cycle. A DAG — directed and acyclic — is what makes topological order and one-pass shortest paths possible.

**Tree** is connected *and* acyclic *and* has exactly one edge fewer than it has nodes. Any two imply the third, which is why textbooks each pick a different pair. Drop connectedness and you have a forest: a tree per component.

**Bipartite** is a two-colouring. Colour a node, colour its neighbours the other colour, and see whether you meet a conflict — you will exactly when there is an odd cycle. Bipartite is the shape matching algorithms need, and grids have it for free — colour them like a chessboard.

**Complete** and **density** are counting rather than walking. Compare the edge count against *n*(*n*−1)/2, the most an undirected graph can have.

## Pseudocode

```text
reached  ← walk from any node, ignoring direction
acyclic  ← no back edge (skip the edge you came by; directed uses colours)
colours  ← two-colour by breadth-first search
tree     ← reached = all and acyclic and edges = nodes − 1
complete ← edges = n(n−1)/2      (n(n−1) if directed)
```

## Complexity

O(V + E) for all of it: three walks over the same graph, plus counting.

## When to use

Before choosing an algorithm. Knowing the graph is a DAG, or bipartite, or sparse, is often what makes an intractable problem easy.

## Pitfalls

Testing connectivity by following arrows in a directed graph: that is *strong* connectivity, a stronger property. Forgetting the parent edge in the undirected cycle test. And treating "no cycle" as "tree" without checking the graph is in one piece.
