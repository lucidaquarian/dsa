# Cuckoo hashing

## Intuition

Open addressing makes a lookup a walk: probe, probe again, until the key or an empty slot turns up. Cuckoo hashing refuses the walk. Every key has exactly two homes — `h1(key)` in the first table, `h2(key)` in the second — and must be in one of them, so a lookup reads two slots and stops, whatever the load factor.

Insertion pays for that. A key takes its first home whether or not the slot is occupied; whoever was there is thrown out, like a cuckoo chick, and falls back to its own other home. That may displace a third key, and so on. Most chains stop within a step or two, because a random slot is usually free.

Sometimes they do not. If the displaced keys form a closed loop, every home in it is held by another member of the loop and no amount of shoving finds an empty slot. There is no repair: pick new hash functions and rebuild both tables. The hop counter exists for that — a cycle detector with a generous margin. Below a load of about 0.5 loops are rare; above it they take over, which is why cuckoo tables are kept half empty.

## Pseudocode

```text
insert(key)
  cur = key
  repeat up to 2m times
    slot = alternate between h1(cur) and h2(cur)
    swap cur with whatever is in that slot
    if the slot was empty, done
  rehash with new hash functions, then insert(key) again

lookup(key)
  return t1[h1(key)] == key or t2[h2(key)] == key
```

## Complexity

Lookup and delete are O(1) worst case: two slot reads, no probe sequence. Insertion is O(1) expected and amortised while the load stays under the threshold; one insert can cost O(m) when it triggers a rebuild, and a rebuild is O(n) plus the chance of needing another. Space is O(m) across two tables, of which only about half is usable.

## When to use

When reads dominate and must not have a tail: routing tables, packet classifiers, and hardware lookups where two parallel memory accesses fit the budget and a probe loop does not.

## Pitfalls

The two hash functions must be independent; derived ones make cycles common. Past the threshold rebuilds go from rare to constant, so the table has to grow rather than merely reseed. And the hop limit must be a real limit: without it, an insert that cycles never returns.
