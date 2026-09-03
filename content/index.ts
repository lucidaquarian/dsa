/**
 * Explainers, one markdown file per algorithm id. Vite inlines them as strings at build time;
 * the registry test checks that every algorithm has one and every file names an algorithm.
 */
const files = import.meta.glob<string>(['./*.md', '!./_*.md'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

export const explainers: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(files).map(([path, text]) => [
    path.replace(/^\.\//, '').replace(/\.md$/, ''),
    text,
  ]),
);

export function explainerFor(id: string): string | null {
  return explainers[id] ?? null;
}

/** Section headings every explainer must carry, in order. Files starting with `_` are templates and not loaded. */
export const REQUIRED_SECTIONS = [
  'Intuition',
  'Pseudocode',
  'Complexity',
  'When to use',
  'Pitfalls',
] as const;
