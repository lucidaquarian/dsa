# LFU cache

## Intuition

LRU asks when an entry was last used. LFU asks how often. Each entry carries a count of its uses, and the one evicted has the smallest count — whatever the workload has shown least interest in, regardless of when it was last touched.

That rule is incomplete, because counts collide constantly: everything starts on one, so a full cache usually has several entries tied at the lowest count. The tie goes to recency — among them, evict the one whose last use is oldest. LFU is LRU nested inside a frequency order, and that nesting is where implementations go wrong. A tie broken the other way still returns every value correctly and only changes what survives.

Keeping it O(1) needs one more idea: instead of searching for the minimum, hold one list per count, each in least-recently-used order, plus a `minCount`. Using an entry moves its node to the back of the next bucket; evicting takes the front of the `minCount` bucket. `minCount` only rises by one on a bump or resets to one when something new arrives, so it is never searched for either.

## Pseudocode

```text
get(key)
  e = map[key]; if none: return miss
  bump(e); return e.value

bump(e)
  buckets[e.count].remove(e)
  if buckets[e.count] empty and minCount == e.count: minCount += 1
  buckets[e.count + 1].pushBack(e)      // newest inside its new count

put(key, value)
  if full: evict buckets[minCount].front()   // lowest count, oldest use
  insert with count 1; minCount = 1
```

## Complexity

O(1) worst case for `get` and `put`: a hash lookup, a constant number of list splices, and a `minCount` update that is either `+1` or a reset. Nothing scans the counts. Space is O(capacity) — a map entry, a node and a count per resident key, plus at most `capacity` non-empty buckets.

## When to use

Workloads with a stable hot set and bursts of one-off traffic: a scan of cold keys sweeps an LRU cache clean but barely dents an LFU one, because scanned keys never pass a count of one.

## Pitfalls

Counts only go up, so an entry popular an hour ago outranks one popular now; real caches add ageing. Breaking the lowest-count tie by anything but least-recent use is the classic bug, invisible to tests that check only returned values. And a new entry has the lowest count there is, so it is next out unless used immediately.
