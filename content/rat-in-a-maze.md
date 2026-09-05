# Rat in a maze

## Intuition

A rat starts in the top-left corner of a grid of open squares and walls, and wants the bottom-right. Nothing about a square says whether it leads anywhere; the only way to find out is to go and see.

So the method is: step onto a square, mark it as part of the route so far, and try the neighbours in a fixed order. If any of them reaches the corner, the route through this square works and the whole chain of calls returns success. If none does, this square is on no route — unmark it and report failure to whoever stepped here.

That unmarking is the part worth watching. Without it the marks record everywhere the rat has been, which is not a route. With it they record only the squares still in play, so the marks left at the end are exactly the ones never taken back — a path from corner to corner.

The mark does a second job too: a square already on the path is refused, which stops the rat circling forever in an open area. This is depth-first search over partial solutions rather than over a graph of nodes, and it is the shape every backtracking problem takes: extend, recurse, undo.

## Pseudocode

```text
procedure SOLVE(r, c)
  if off the grid, a wall, or already on the path
    return false
  mark (r, c) as on the path
  if (r, c) is the goal
    return true
  for each of the four neighbours
    if SOLVE(neighbour) return true
  unmark (r, c)                        // no route runs through here
  return false
```

## Complexity

O(R·C) space for the marks and the call stack, which can be as deep as there are open squares. Time is exponential in the worst case, since a square can be entered from several directions across different partial paths.

## When to use

Path-finding when any path will do, and the simplest place to watch backtracking work. For shortest routes, breadth-first search is the right tool: it finds the fewest-step path directly and never undoes anything.

## Pitfalls

Forgetting to unmark leaves a trail rather than a route, and blocks squares a later path needed. Marking on the way in matters just as much: without it the search revisits a square on the same path and loops. And "no route found" means "no route exists" only because every option really was tried — a search that gives up early says the first while meaning nothing.
