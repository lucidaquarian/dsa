# Open addressing: double hashing

## Intuition

Double hashing is open addressing where the probe step depends on the key. The home slot is `key mod m`, and the `i`th probe adds `i × step` with `step = 1 + (key mod (m − 1))`. Keys colliding at one home almost always have different steps, so their paths separate at once.

This defeats both the merging runs of linear probing and the shared paths of quadratic probing. The step is always between 1 and `m − 1`, never zero, and when `m` is prime the sequence visits every slot.

On the canvas, watch two keys collide at one slot and hop away by different strides. Occupied slots stay evenly spread as the table fills.

## Pseudocode

```text
PROBE(key, i) = (key + i × (1 + key mod (m − 1))) mod m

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

- A home-slot hit is `O(1)`.
- Under uniform hashing the expected probes for a miss are `O(1/(1−α))`; with `α ≤ 0.7` that is roughly three.
- If the step shares a factor with `m`, the sequence cycles over a subset and the loop can run `m` times: the `O(n)` worst case.
- Space is `O(m)` for the slot array plus tombstone flags.

## When to use

- Open-addressing tables that must run at higher load than quadratic probing allows.
- Prefer linear probing when sequential memory access dominates, and chaining for deletion-heavy workloads.

## Pitfalls

- `m` should be prime; after doubling it is even, and some steps cycle through half the slots.
- Deriving both hashes from the same key bits makes them correlated.
