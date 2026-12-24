import { Link } from 'react-router';
import { catalogue as registry } from '@/algorithms/catalogue';
import { HomePreview } from '@/components/HomePreview';
import { TopicGrid } from '@/components/TopicGrid';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export function HomePage() {
  useDocumentTitle('AlgoGarden');
  const groups = registry.byCategory();
  const first = registry.all[0];
  // Counted, never written down. The figure appears in three places, and a typed one goes stale
  // the first time a category grows.
  const total = registry.all.length;

  return (
    <div className="scroll-thin flex h-full flex-col gap-10 overflow-y-auto p-6 lg:p-10">
      <div className="flex flex-col gap-6">
        <div className="flex max-w-2xl flex-col gap-4">
          <p className="text-ink-muted text-[13px]">
            {total} algorithms across {groups.length} topics.
          </p>
          <h1 className="text-[36px] leading-[1.06] font-extrabold tracking-[-0.03em] text-balance lg:text-[44px]">
            Watch algorithms think, one step at a time.
          </h1>
          <p className="text-ink-muted max-w-[520px] text-[15px] leading-relaxed text-pretty lg:text-[15px]">
            Every move shows the code line that caused it and a plain explanation of why. Play,
            pause, scrub, and change the input to see what changes.
          </p>
          {/* The button leads and the rest follow it quietly. They stay links rather than moving
              into Browse, as the review wanted: the rail that holds them is desktop-only and the
              phone's sheet does not carry the race or the graph editor, so moving them would
              orphan two pages on a phone. */}
          <div className="mt-1 flex flex-wrap items-center gap-3">
            {first && (
              <Link
                to={`/${first.category}/${first.id}`}
                className="btn btn-primary px-5 py-3 text-[15px]"
              >
                Start with {first.name}
              </Link>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] font-semibold">
            {(
              [
                ['/curriculum', 'Follow the curriculum'],
                ['/race', 'Race the sorters'],
                ['/graph-editor', 'Draw a graph'],
              ] as const
            ).map(([to, label]) => (
              <Link key={to} to={to} className="tap underline-offset-4 hover:underline">
                {label}
              </Link>
            ))}
          </div>
        </div>
        {/*
          Shown, not described, and shown at every width.
          It used to sit beside the headline and vanish below xl, which meant that on a phone
          this page promised you could watch an algorithm think and then showed you no
          algorithm. The old reason was that stacking it pushes the catalogue off the fold — but
          the catalogue is one scroll away and the claim is the thing that has to be credible,
          so the trade goes the other way.
        */}
        <HomePreview />
      </div>

      <TopicGrid />
    </div>
  );
}
