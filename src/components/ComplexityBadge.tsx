import type { Complexity } from '@/engine/registry';

export function ComplexityBadge({ complexity }: { complexity: Complexity }) {
  const cell = (label: string, value: string) => (
    <div className="flex flex-col">
      <span className="text-ink-muted text-[10px] uppercase tracking-wide">{label}</span>
      <span className="font-mono text-xs whitespace-nowrap">{value}</span>
    </div>
  );
  return (
    <div
      className="border-border grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border p-2"
      aria-label="Complexity"
    >
      {cell('Best', complexity.time.best)}
      {cell('Average', complexity.time.average)}
      {cell('Worst', complexity.time.worst)}
      {cell('Space', complexity.space)}
    </div>
  );
}
