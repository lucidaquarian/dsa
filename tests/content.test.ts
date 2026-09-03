import { describe, expect, it } from 'vitest';
import { explainers, REQUIRED_SECTIONS } from '@content/index';
import { registry } from '@/algorithms';

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

describe('explainers', () => {
  it('every algorithm has an explainer with the required sections in order, and no stray files', () => {
    const ids = new Set(registry.all.map((a) => a.id));
    const files = Object.keys(explainers).filter((k) => !k.startsWith('_'));
    for (const id of ids) expect(files, `content/${id}.md is missing`).toContain(id);
    for (const file of files) expect(ids, `content/${file}.md names no algorithm`).toContain(file);
    for (const id of ids) {
      const text = explainers[id] ?? '';
      const headings = [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1]?.trim());
      expect(headings, `sections of ${id}`).toEqual([...REQUIRED_SECTIONS]);
      expect(text.startsWith('# '), `${id} starts with a title`).toBe(true);
      expect(
        /^## Pseudocode\r?\n(\r?\n)*```/m.test(text),
        `${id} has a fenced pseudocode block`,
      ).toBe(true);
      const count = words(text);
      expect(count, `${id} word count`).toBeGreaterThanOrEqual(150);
      expect(count, `${id} word count`).toBeLessThanOrEqual(420);
      expect(text, `${id} mentions no assistant`).not.toMatch(
        /\b(ai|assistant|chatgpt|claude|llm)\b/i,
      );
    }
  });
});
