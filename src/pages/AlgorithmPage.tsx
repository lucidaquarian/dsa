import { useEffect } from 'react';
import { useParams } from 'react-router';
import { Canvas } from '@/components/Canvas';
import { CodePanel } from '@/components/CodePanel';
import { ExplanationPanel } from '@/components/ExplanationPanel';
import { InputPanel } from '@/components/InputPanel';
import { PlaybackControls } from '@/components/PlaybackControls';
import { Scrubber } from '@/components/Scrubber';
import { SpeedSlider } from '@/components/SpeedSlider';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';
import { useSessionStore } from '@/store/sessionStore';

export function AlgorithmPage() {
  const { algorithmId = '' } = useParams();
  const select = useSessionStore((s) => s.select);
  const algorithm = useSessionStore((s) => s.algorithm);
  const error = useSessionStore((s) => s.error);
  const controller = usePlaybackController();
  const { cursor, total } = usePlaybackState();
  useKeyboardShortcuts();

  useEffect(() => {
    select(algorithmId);
  }, [algorithmId, select]);

  if (algorithm?.id !== algorithmId) {
    return <div className="p-6 text-sm">{error ?? 'Loading…'}</div>;
  }
  const event = controller.currentEvent();

  return (
    <div className="flex h-full flex-col lg:flex-row">
      <section className="flex min-h-[420px] flex-1 flex-col lg:min-h-0">
        <header className="border-border flex items-center justify-between border-b px-4 py-2">
          <h1 className="text-base font-semibold">{algorithm.name}</h1>
          <span className="text-ink-muted hidden text-xs sm:inline">
            Space play · ← → step · Home/End · R random
          </span>
        </header>
        <div className="min-h-0 flex-1">
          <Canvas />
        </div>
        {error && (
          <div className="px-4 py-1 text-xs" style={{ color: 'var(--color-state-error)' }}>
            {error}
          </div>
        )}
        <footer className="border-border flex flex-wrap items-center gap-3 border-t px-4 py-2">
          <PlaybackControls />
          <Scrubber />
          <SpeedSlider />
        </footer>
      </section>
      <aside className="border-border flex w-full flex-col border-t lg:w-[380px] lg:border-t-0 lg:border-l">
        <div className="border-border min-h-[200px] flex-1 overflow-hidden border-b">
          <CodePanel source={algorithm.source.ts} activeLine={event?.line ?? null} />
        </div>
        <ExplanationPanel
          algorithm={algorithm}
          event={event}
          message={controller.currentMessage()}
          cursor={cursor}
          total={total}
        />
        <div className="border-border border-t">
          <InputPanel schema={algorithm.inputSchema} />
        </div>
      </aside>
    </div>
  );
}
