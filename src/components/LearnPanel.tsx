import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { explainerFor } from '@content/index';

/** The page already shows the algorithm name as its heading; keep the file's title for screen readers only. */
const components = {
  h1: ({ children }: { children?: React.ReactNode }) => <h2 className="sr-only">{children}</h2>,
};

/** Renders the markdown explainer for an algorithm, or a short note when none exists yet. */
export function LearnPanel({ algorithmId }: { algorithmId: string }) {
  const text = explainerFor(algorithmId);
  if (text === null) {
    return (
      <div className="text-ink-muted p-4 text-[15px]" data-testid="learn-panel">
        No explainer for this algorithm yet.
      </div>
    );
  }
  return (
    <div
      className="prose-learn scroll-thin h-full overflow-y-auto px-4 py-3"
      data-testid="learn-panel"
      tabIndex={0}
    >
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </Markdown>
    </div>
  );
}

export default LearnPanel;
