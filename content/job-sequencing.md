# Job sequencing with deadlines

## Intuition

Each job takes exactly one unit of time, pays a fixed profit, and pays nothing unless it finishes by its deadline. There are more jobs than there is time, so some must be turned away. Which ones?

Two decisions make it work, and they are separate. The first is the order to *consider* jobs in: by profit, richest first. Since every job occupies exactly one slot, a cheaper job can never buy room that a dearer one needed — there is no bargain to be had by taking two small jobs instead of a big one, because two jobs cost two slots whatever they pay.

The second is where to *put* a job once chosen: in the latest free slot before its deadline. That leaves the early slots for jobs that have no choice. A job due at time 1 can only ever go in the first slot, so filling that slot early with something that could have run later is how profit gets thrown away.

Together these give the optimum, not merely a good answer. The structure behind that is a matroid — the schedulable sets of jobs form one — and greedy by weight is the right algorithm on a matroid. It is also why the reasoning collapses once jobs have different durations: the one-slot-each assumption was doing the work.

## Pseudocode

```text
procedure SCHEDULE(jobs)
  sort jobs by profit, descending
  slot[1..maxDeadline] ← empty
  for job in jobs
    for s from job.deadline down to 1
      if slot[s] is empty
        slot[s] ← job
        break                              // placed as late as it may run
  return the filled slots
```

## Complexity

O(n log n) to sort, then up to d steps per job to find a free slot: O(n·d) with a plain array. A disjoint-set structure pointing each slot at the next free one below brings placing down to near-constant, giving O(n log n).

## When to use

Unit-length tasks with hard deadlines and per-task rewards: batch jobs on one machine, advertising slots, tasks that expire. Once durations vary or machines multiply, the rule stops being optimal.

## Pitfalls

Placing a job in the *earliest* free slot instead of the latest is the classic bug, and it produces a valid-looking schedule that quietly earns less. Sorting by deadline rather than profit is the other. And "refused" must mean every slot up to the deadline was already taken by something richer — not merely that the first one tried was full.
