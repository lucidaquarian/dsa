# 2-SAT via strongly connected components

## Intuition

A clause `a ∨ b` is really two threats: if `a` is false then `b` had better be true, and if `b` is false then `a` had better be true. Write both as arrows between literals and the whole formula becomes one directed graph on `2n` nodes.

Implication is transitive, so anything reachable from a literal is forced by it. If two literals reach each other they must take the same value — and a set of literals that all reach each other is exactly a strongly connected component. The formula is unsatisfiable precisely when some variable sits in a component with its own negation, because then `x` forces `¬x` and back again.

When no variable clashes, the component order hands over an assignment. Tarjan finishes a component only once everything it implies is finished, so taking whichever literal of a pair has the lower number can never pick both ends of an arrow the wrong way round.

## Pseudocode

```text
procedure TWO-SAT(clauses, n)
  build graph g on literals 1..n and -1..-n
  for each clause (a, b)
    add arc (-a → b)
    add arc (-b → a)
  comp ← STRONGLY-CONNECTED-COMPONENTS(g)   // sinks numbered first
  for i in 1..n
    if comp[i] = comp[-i] then return unsatisfiable
  for i in 1..n
    value[i] ← comp[i] < comp[-i]
  return value
```

## Complexity

The graph has `2n` nodes and `2m` arcs, one pair per clause, built in one pass. One depth-first search touches each node and each arc once, so components cost O(n + m), and the two loops over the variables add O(n). Nothing is repeated: O(n + m) time, and O(n + m) space for the graph.

## When to use

- Any constraint that reduces to pairs: two-colouring with exceptions, scheduling one of two slots, placing one of two options per item.
- When you need a witness rather than a yes or no.
- Three literals per clause is NP-complete, so this does not stretch to 3-SAT.

## Pitfalls

- Adding only one implication per clause. Many instances still come out right, which is what makes the bug survive.
- Reading the assignment from the wrong end of the component order, which fails only on some instances.
- Components must be numbered in the order the search finishes them; renumbering breaks the rule.
