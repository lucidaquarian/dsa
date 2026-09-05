# Backtracking m-colouring

## Intuition

Greedy answers "give me *a* colouring". This one answers a harder question: can this graph be coloured with **exactly** *m* colours?

That is a question about *every* assignment, so a single pass cannot settle it. The search takes the nodes in order and, at each, tries each colour in turn. If a colour clashes with a neighbour already coloured, it is skipped without recursing. If it fits, the search moves on — and if everything below fails, the choice is **taken back** and the next colour tried.

That undo is the difference between a rule and a search. Greedy commits: whatever colour it picks, it keeps. Here a choice is provisional, and becomes final only when the rest of the graph has been coloured around it.

Pruning matters more than it looks. Checking before recursing, rather than placing and discovering the clash later, keeps the search far below the *m*<sup>*V*</sup> assignments that exist — on a real graph most branches die at the first neighbour.

But pruning does not change the worst case. Deciding *m*-colourability is NP-complete for *m* ≥ 3, and no amount of cleverness in the ordering makes that go away. For *m* = 2 the problem collapses: two-colourable means bipartite, which one breadth-first sweep settles in linear time. The jump between two colours and three is one of the sharpest in the subject.

A failure is worth as much as a success and costs more: "no colouring exists" is a claim about the whole search space, so it must be exhausted. There is no early exit as there is when the answer is yes.

## Pseudocode

```text
function PLACE(i)
  if i = |nodes|: return true            // all coloured
  for c ← 0 to m − 1
    if some neighbour of nodes[i] has c: continue
    colour[nodes[i]] ← c
    if PLACE(i + 1): return true
    unset colour[nodes[i]]               // take it back
  return false
```

## Complexity

O(m<sup>V</sup>) in the worst case, and much less in practice thanks to pruning. Space is O(V) for the assignment plus the recursion depth.

## When to use

When you need the exact answer for a fixed budget: exam timetabling with a fixed number of slots, register allocation with a fixed number of registers, Sudoku (a 9-colouring).

## Pitfalls

Forgetting the undo, which turns the search into a slow greedy. Checking for a clash after placing rather than before, which multiplies the work. And expecting it to scale: beyond a few dozen constrained nodes, use a real solver.
