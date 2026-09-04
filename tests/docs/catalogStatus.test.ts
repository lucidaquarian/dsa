import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';

const root = process.cwd();
const read = (p: string) => readFileSync(path.resolve(root, p), 'utf8');
const map = JSON.parse(read('docs/catalog-map.json')) as Record<string, string[]>;

/**
 * `docs/CATALOG_STATUS.md` is generated, and the mapping behind it is written by hand
 * because Appendix A is prose and the registry has ids. Both halves rot silently unless
 * something checks them, which is what this is.
 */
describe('catalogue status', () => {
  it('is regenerated from the spec and the map, with nothing stale on disk', () => {
    expect(() =>
      execFileSync('node', ['scripts/catalog-status.mjs', '--check'], { cwd: root }),
    ).not.toThrow();
  });

  it('names every Appendix A topic exactly once', () => {
    const spec = read('docs/SPEC.md');
    const start = spec.indexOf('## Appendix A');
    const end = spec.indexOf('## Appendix B');
    const body = spec.slice(start, end === -1 ? undefined : end);
    const topics = [...body.matchAll(/^\|\s*(.+?)\s*\|\s*[\d][\da-c\s/,]*\s*\|\s*$/gm)]
      .map((m) => m[1] ?? '')
      .filter((t) => t !== 'Topic');
    const inAppendix = new Set(topics);

    for (const topic of inAppendix)
      expect(Object.keys(map), `${topic} is missing from the map`).toContain(topic);
    for (const topic of Object.keys(map))
      expect(inAppendix, `${topic} is in the map but not the appendix`).toContain(topic);
  });

  it('names only algorithms that exist, and every built algorithm somewhere', () => {
    const ids = new Set(registry.all.map((a) => a.id));
    const named = new Set(Object.values(map).flat());

    for (const id of named) {
      if (id.startsWith('feature:')) continue; // a page-less part of the app, named on purpose
      expect(ids, `the map names ${id}, which is not in the registry`).toContain(id);
    }
    for (const id of ids)
      expect(named, `${id} is built but covers no Appendix A topic`).toContain(id);
  });

  it('counts the same coverage the document reports', () => {
    const doc = read('docs/CATALOG_STATUS.md');
    const covered = Object.values(map).filter((v) => v.length > 0).length;
    const total = Object.keys(map).length;
    expect(doc).toContain(`lists **${String(total)}** topics`);
    expect(doc).toContain(`**${String(covered)}** are covered`);
    expect(doc).toContain(`**${String(total - covered)}** are not`);
  });
});
