import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { sourceLines } from '@/engine/registry';

/**
 * How much of its own code a page walks.
 *
 * The code panel highlights the line the current step is executing, and on two pages it barely
 * moved: palindrome partitioning pointed at two lines of sixteen, bitmask subsets two of eleven.
 * Both had the same cause, and it was not laziness — the narration was written and then thrown
 * away. `line()` and `say()` arm the next event, so an opening sentence set up before a loop is
 * discarded the moment the loop's first step arms its own, and nothing says a word.
 *
 * Palindrome partitioning had a second, worse version of it: its whole cuts pass ran without
 * emitting anything, while the summary at the end described "a second pass that walks the string
 * once more" — a walk the animation never showed.
 */

/** Every distinct source line a page's events point at, over three seeds. */
function walked(id: string): { hit: number[]; total: number } {
  const meta = registry.byId(id);
  if (!meta) throw new Error(`no algorithm ${id}`);
  const hit = new Set<number>();
  for (const seed of [1, 4, 9]) {
    for (const event of meta.run(meta.generateInput(seed)).events) {
      const line: unknown = Reflect.get(event, 'line');
      if (typeof line === 'number') hit.add(line);
    }
  }
  return { hit: [...hit].sort((a, b) => a - b), total: sourceLines(meta.source.ts).length };
}

describe('a page walks its own code', () => {
  it('points at every phase of palindrome partitioning, including the pass that was silent', () => {
    const { hit } = walked('palindrome-partitioning');
    // The table (7), the cuts pass opening (10) and the cuts loop (14) were all unreachable
    // before: 3 and 15 were the only two lines the highlight ever sat on.
    expect(hit).toContain(3);
    expect(hit).toContain(7);
    expect(hit).toContain(10);
    expect(hit).toContain(14);
    expect(hit).toContain(15);
  });

  it('animates the cuts pass rather than describing one that never happened', () => {
    const meta = registry.byId('palindrome-partitioning');
    if (!meta) throw new Error('missing');
    const trace = meta.run(meta.generateInput(4));
    const onCutsPass = trace.events.filter((e) => e.line === 14);
    // One step per position of the string, so the walk the summary talks about is on screen.
    expect(onCutsPass.length).toBeGreaterThan(3);
  });

  it('points at the mask line of bitmask subsets, and at its opening', () => {
    const { hit } = walked('bitmask-subsets');
    expect(hit).toContain(3);
    expect(hit).toContain(4);
    expect(hit).toContain(7);
  });

  it('leaves no page in the catalogue pointing at two lines or fewer', () => {
    // The check that found both. A page whose code panel never moves is teaching from a still
    // picture, whatever the canvas is doing.
    const thin: string[] = [];
    for (const meta of registry.all) {
      const total = sourceLines(meta.source.ts).length;
      if (total <= 6) continue;
      const { hit } = walked(meta.id);
      if (hit.length <= 2) thin.push(`${meta.id}: ${String(hit.length)} of ${String(total)} lines`);
    }
    expect(thin.sort()).toEqual([]);
  });
});
