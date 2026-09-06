# Convex hull trick

## Intuition

Some DP recurrences look like dp[*i*] = min over *j* < *i* of dp[*j*] + m[*j*]·x[*i*]. Read as a function of x[*i*], each term is a **line**: slope m[*j*], intercept dp[*j*]. Every earlier answer contributes one line, and dp[*i*] is the lowest of them at x[*i*].

The lowest of a set of lines is their lower envelope, which is convex, and most lines never touch it. A line lying above the crossing point of its two neighbours is below nothing anywhere: no query can ever choose it. Drop it. What is left is a hull, ordered by slope, whose pieces are exactly the lines that can win.

That alone gives a logarithmic query by binary search. If the slopes arrive in decreasing order and the queries in increasing order — the common case — you do not need even that. The winning line can only move rightwards, so keep a pointer and let it walk. Across the run it moves at most once per line, so the queries cost linear time in total.

The grid is the evidence. A row is a query, a column a line, and a cell is filled only when that line was evaluated. The plain loop fills every cell below the diagonal; the hull fills a thin band, and greyed columns are lines discarded outright.

## Pseudocode

```text
hull ← [line 0]; at ← 0
for i ← 1 to n − 1
  while at + 1 < |hull| and value(hull[at+1], x[i]) ≤ value(hull[at], x[i]): at++
  dp[i] ← value(hull[at], x[i])
  line ← (slope m[i], intercept dp[i])
  while |hull| ≥ 2 and hull[−1] is above where hull[−2] and line cross: pop
  push line
```

## Complexity

O(*n*) time and O(*n*) space with monotone slopes and monotone queries — each line is pushed once, popped at most once, and the pointer only moves forward. O(*n* log *n*) with binary search if the queries are unordered, or a Li Chao tree if the slopes are too.

## When to use

A recurrence whose transition is linear in a query value with coefficients from earlier answers: batched job scheduling, or cutting a sequence into segments with a product cost.

## Pitfalls

Popping with the wrong strictness when two slopes are equal. Forgetting to pull the pointer back when a pop shortens the hull below it. And reaching for the pointer version when the queries are not sorted — it silently returns wrong answers rather than slow ones.
