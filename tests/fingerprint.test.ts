import { describe, it } from 'vitest';
import { registry } from '@/algorithms';

describe('fingerprint', () => {
  it('prints a digest of each new page', () => {
    const ids = [
      'digit-dp',
      'tree-max-independent-set',
      'tree-diameter-dp',
      'knuth-optimization',
      'convex-hull-trick',
    ];
    for (const id of ids) {
      const meta = registry.byId(id);
      if (!meta) throw new Error(id);
      const parts: string[] = [];
      for (let seed = 0; seed < 16; seed++) {
        const trace = meta.run(meta.generateInput(seed));
        const last = trace.snapshots.at(-1) ?? trace.initial;
        parts.push(`${JSON.stringify(trace.events)}:${JSON.stringify(last)}`);
      }
      let h = 0;
      const text = parts.join('|');
      for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
      console.log(`FP ${id} ${h} len=${text.length}`);
    }
  });
});
