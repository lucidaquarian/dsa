import { Link } from 'react-router';
import { registry } from '@/algorithms';

export function HomePage() {
  const first = registry.all[0];
  return (
    <div className="flex flex-col gap-3 p-6">
      <h1 className="text-xl font-semibold">AlgoGarden</h1>
      <p className="text-ink-muted max-w-prose text-sm">
        Pick an algorithm from the sidebar to watch it run step by step with synchronized code and
        narration. Use the controls to play, pause, step, scrub, and change speed.
      </p>
      {first && (
        <Link
          to={`/${first.category}/${first.id}`}
          className="text-state-pointer text-sm underline"
        >
          Start with {first.name}
        </Link>
      )}
    </div>
  );
}
