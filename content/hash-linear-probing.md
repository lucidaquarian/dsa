# Open addressing: linear probing

## Intuition

Open addressing stores every key directly in the slot array with no chains. When the home slot `key mod m` is taken, linear probing steps to the next slot, wrapping round, until it finds an empty one. Searching follows the same path and stops at the first truly empty slot.

Deletion needs tombstones. Emptying a slot outright would break every probe path through it, so deletion only marks the slot. Searches step over tombstones; inserts remember the first tombstone met and reuse it if the key is absent. Above 0.7 occupancy the table doubles and reinserts only live keys.

On the canvas, watch a colliding key slide right until it finds a gap, and watch neighbouring runs merge into one block. That is primary clustering.

## Pseudocode

```text
PROBE(key, i) = (key + i) mod m

INSERT(key)
  for i in 0 .. m−1
    s ← PROBE(key, i)
    if slots[s] = key then return
    remember the first tombstone s as free
    if s is truly empty then PLACE(free or s, key); return
  if free exists then PLACE(free, key) else REHASH(); INSERT(key)

PLACE(s, key): store key; if size > 0.7 m then REHASH()
SEARCH(key): follow PROBE until key or a truly empty slot
DELETE(key): SEARCH, then mark the slot as a tombstone
```

## Complexity

- A key found or placed at its home slot costs one hash and one comparison, `O(1)`.
- With load factor `α` the expected probes for a miss are `O(1/(1−α))`; capping `α` at 0.7 bounds this near three.
- One cluster spanning the table forces up to `n` probes, the `O(n)` worst case.
- Space is `O(m)` for the slot array plus the parallel tombstone array; no per-key nodes.

## When to use

- Small keys and read-heavy workloads where cache locality matters.
- Memory-constrained tables, since there are no chain pointers.
- Prefer quadratic or double hashing when clustering appears, and chaining when deletions are frequent.

## Pitfalls

- Tombstones count as occupied, so a mostly deleted table probes slowly until a rehash.
- Forgetting to stop at a truly empty slot makes a miss scan the whole table.
- Reusing a tombstone before scanning to an empty slot would create duplicates.
