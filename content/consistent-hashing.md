# Consistent hashing

## Intuition

Spreading keys over `n` servers with `hash(key) % n` works until `n` changes. Every remainder changes with the divisor, so removing one server of four reshuffles roughly three quarters of the keys — a stampede for a change that concerned one machine.

Consistent hashing removes the divisor. Hash servers and keys into the *same* circular space, and let each key belong to the first server point clockwise from it. A server now owns an arc, not a residue class. Delete it and only its arcs disappear; the keys inside them fall through to the next point clockwise, and every other key is untouched because no other point moved. Add a server and it splits the arcs it lands in, taking the near half of each. The keys that move are exactly the ones that changed hands.

One point per server would make the arcs wildly uneven: random points on a circle leave very different gaps, and one unlucky server takes a huge share. So each server is hashed several times under different names. These virtual nodes are the second half of the idea — `v` points per server cut the spread of arc sizes by about `√v`, and a departing server's load is handed to `v` neighbours instead of dumped on one.

## Pseudocode

```text
add(server, v)
  for r in 0 .. v-1
    ring.insert(hash(server + "#" + r) -> server)

remove(server)
  ring.delete every point owned by server

owner(key)
  p = ring.firstPointAtOrAfter(hash(key))
  return p ?? ring.firstPoint          // wrap past the top
```

## Complexity

Lookup is a successor search over `nv` sorted points: O(log nv) with a balanced tree or binary search, O(1) expected with a bucketed ring. Adding or removing a server touches `v` points, O(v log nv). Space is O(nv). Expected keys moved when one of `n` servers leaves is `K/n`; under `hash % n` it is about `K(1 − 1/(n−1))`.

## When to use

Sharded caches, distributed key-value stores, and routing across a fleet that scales up and down.

## Pitfalls

Too few virtual nodes and the balance is poor, which no correctness test sees because every lookup still returns the right server. Hashing a server by address means a replaced machine loses its arcs. And colliding points must be broken deterministically, or clients disagree about who owns a key.
