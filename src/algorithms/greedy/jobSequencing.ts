import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { generateJobs, jobList, jobsSchema, type JobsInput } from './input';

const source = `function schedule(jobs: Job[]): Job[] {
  jobs.sort((a, b) => b.profit - a.profit);       // richest first
  const slot: (Job | null)[] = new Array(maxDeadline).fill(null);
  for (const job of jobs) {
    for (let s = job.deadline - 1; s >= 0; s--) { // latest free slot before the deadline
      if (slot[s] === null) { slot[s] = job; break; }
    }
  }
  return slot.filter(Boolean);
}
`;

export const jobSequencing = defineAlgorithm({
  id: 'job-sequencing',
  name: 'Job sequencing with deadlines',
  category: 'greedy',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n·d)', worst: 'O(n·d)' },
    space: 'O(d)',
  },
  tags: ['greedy', 'scheduling', 'deadlines'],
  source: { ts: source },
  inputSchema: jobsSchema,
  generateInput: (seed) => generateJobs(seed),
  run(input: JobsInput) {
    const jobs = [...jobList(input)].sort(
      (a, b) => b.profit - a.profit || a.id.localeCompare(b.id),
    );
    const slots = Math.max(...jobs.map((job) => job.deadline), 1);
    const cells: CellValue[][] = [Array.from({ length: slots }, () => null)];
    const t = GridTracer.fromCells(cells, {
      rowLabels: ['slot'],
      colLabels: Array.from({ length: slots }, (_, i) => String(i + 1)),
    });

    const taken: (string | null)[] = Array.from({ length: slots }, () => null);
    let earned = 0;
    let refused = 0;
    const waiting = [...jobs];

    const show = (): void => {
      t.auxiliary('jobs', 'map', {
        'still to consider':
          waiting.length === 0
            ? '—'
            : waiting
                .map((job) => `${job.id}:${String(job.profit)}/${String(job.deadline)}`)
                .join('  '),
        profit: earned,
      });
    };

    t.line(2)
      .say(
        `Each job takes one slot and pays only if it finishes by its deadline. Every slot is ` +
          'worth the same, so the order to consider them in is by profit, richest first — and ' +
          'the only question left is where to put each one.',
      )
      .note('sorted');
    show();

    for (const job of jobs) {
      waiting.shift();
      t.line(4)
        .say(`${job.id} pays ${String(job.profit)} and must run by slot ${String(job.deadline)}.`)
        .highlightCell(
          Array.from({ length: job.deadline }, (_, s): CellRef => [0, s]),
          'compare',
        );
      show();

      let placed = -1;
      for (let s = job.deadline - 1; s >= 0; s--) {
        if (taken[s] === null) {
          placed = s;
          break;
        }
      }
      if (placed === -1) {
        refused++;
        // Jobs are considered richest first, so an occupant is worth at least as much as the
        // job being refused — not necessarily more. Two jobs paying the same is enough to make
        // the stronger claim false, and that claim is the page's whole case for the order.
        const occupants = Array.from({ length: job.deadline }, (_, s) => taken[s]).map(
          (id) => jobs.find((one) => one.id === id)?.profit ?? 0,
        );
        const dearer = occupants.every((profit) => profit > job.profit);
        t.line(5)
          .say(
            `Every slot up to ${String(job.deadline)} is already taken by something worth ` +
              `${dearer ? 'more' : 'at least as much'}, so ${job.id} cannot run at all.`,
          )
          .note(`${job.id} refused`);
        show();
        continue;
      }
      taken[placed] = job.id;
      earned += job.profit;
      t.line(6)
        .say(
          `Put ${job.id} in slot ${String(placed + 1)} — the latest one free before its deadline. ` +
            'Placing it as late as possible leaves the early slots for jobs that have no choice.',
        )
        .setCell(0, placed, job.id);
      t.highlightCell([[0, placed]], 'found');
      show();
    }

    t.highlightCell([], 'compare');
    const filled = taken.filter((id) => id !== null).length;
    t.line(9)
      .say(
        `${plural(filled, 'job')} scheduled for ${String(earned)}, ` +
          `${plural(refused, 'job')} turned away. Taking the richest job first is safe here for ` +
          'a reason worth naming: every job occupies exactly one slot, so a cheaper job can ' +
          'never buy room that a dearer one needed.',
      )
      .auxiliary('result', 'map', {
        profit: earned,
        scheduled: filled,
        refused,
        order: taken.map((id) => id ?? '·').join(' '),
      });
    return t.finish();
  },
});
