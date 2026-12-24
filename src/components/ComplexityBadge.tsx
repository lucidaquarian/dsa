import type { Complexity } from '@/engine/registry';

/**
 * The four numbers, as a plain 2×2 grid under a rule.
 *
 * They used to sit in a filled box, which gave them the same weight as the narration above —
 * and the narration is what the page is for. A rule and a pair of columns keep them findable
 * without competing.
 */
export function ComplexityBadge({ complexity }: { complexity: Complexity }) {
  const cell = (label: string, value: string) => (
    <div className="flex flex-col gap-0.5">
      <span className="panel-title">{label}</span>
      <span className="font-mono text-[13px] whitespace-nowrap">{value}</span>
    </div>
  );
  return (
    <div
      className="border-border grid grid-cols-2 gap-x-4 gap-y-2.5 border-t pt-3"
      aria-label="Complexity"
    >
      {cell('Best', complexity.time.best)}
      {cell('Average', complexity.time.average)}
      {cell('Worst', complexity.time.worst)}
      {cell('Space', complexity.space)}
    </div>
  );
}
