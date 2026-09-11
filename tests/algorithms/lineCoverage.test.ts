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

  /**
   * What the cuts pass says about itself, checked against the string it says it about.
   *
   * The first version of this narration said `"aab" takes 1 cut, cutting after 2` — but 2 is
   * where the *last piece starts*, so the cut goes before it, not after; and on a prefix needing
   * no cuts at all it still announced a cut "after 0". Prose that describes the animation wrongly
   * is worse than prose that is missing, because a reader has no way to tell.
   */
  it('describes each prefix the way the table actually answers it', () => {
    const meta = registry.byId('palindrome-partitioning');
    if (!meta) throw new Error('missing');
    const input = meta.generateInput(4) as { text?: string };
    const text = (input.text ?? '').slice(0, 12);
    const trace = meta.run(input);

    /** Fewest cuts for a string, worked out independently of the page. */
    const minCuts = (s: string): number => {
      const isPal = (a: number, b: number): boolean => {
        for (let x = a, y = b; x < y; x++, y--) if (s[x] !== s[y]) return false;
        return true;
      };
      const best = Array.from({ length: s.length + 1 }, () => Number.POSITIVE_INFINITY);
      best[0] = -1;
      for (let j = 1; j <= s.length; j++)
        for (let i = 0; i < j; i++)
          if (isPal(i, j - 1)) best[j] = Math.min(best[j] ?? 0, (best[i] ?? 0) + 1);
      return best[s.length] ?? 0;
    };

    const steps = trace.events.filter((e) => e.line === 14);
    expect(steps.length, 'one step per position').toBe(text.length);

    steps.forEach((event, index) => {
      const j = index + 1;
      const prefix = text.slice(0, j);
      const message = event.message ?? '';
      const where = `${prefix} (j=${String(j)})`;
      expect(message, where).toContain(`"${prefix}"`);
      expect(message, `${where}: the cut is before the last piece, not after it`).not.toContain(
        'cutting after',
      );

      if (minCuts(prefix) === 0) {
        expect(message, `${where}: a palindrome needs no cut described`).toContain(
          'no cuts at all',
        );
        return;
      }

      const count = /takes (\d+) cuts?/.exec(message);
      expect(count?.[1], `${where}: says how many cuts`).toBe(String(minCuts(prefix)));

      const piece = /The last piece is "([^"]*)"/.exec(message)?.[1] ?? '';
      const start = j - piece.length;
      expect(piece, `${where}: names the piece it cuts off`).toBe(text.slice(start, j));
      const reversed = piece.split('').reverse().join('');
      expect(reversed, `${where}: and that piece is a palindrome`).toBe(piece);
      expect(message, `${where}: cuts before where the piece starts`).toContain(
        `just before ${String(start)}`,
      );
      expect(message, `${where}: and names the cell that says so`).toContain(
        `[${String(start)}][${String(j - 1)}]`,
      );
      if (event.type === 'highlightCell') {
        expect(event.cells, `${where}: highlights that same cell`).toEqual([[start, j - 1]]);
      }
    });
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
