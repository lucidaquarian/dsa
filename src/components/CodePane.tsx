import { useState } from 'react';
import { sourceLines } from '@/engine/registry';
import { CodePanel } from './CodePanel';

interface Props {
  source: string;
  activeLine: number | null;
}

/**
 * The listing, beside the drawing rather than behind a tab.
 *
 * It used to share a tabbed card with the explainer, so reading about the algorithm cost you the
 * line it was running, and the line and the drawing it caused were in different boxes with
 * different headers. Here they are two panes of one card with one sentence under both.
 */
export function CodePane({ source, activeLine }: Props) {
  return (
    <div className="border-border bg-surface-alt/40 hidden min-h-0 flex-col border-l lg:flex lg:w-[352px] xl:w-[400px]">
      <div className="flex items-baseline justify-between gap-2 px-3.5 pt-3 pb-1.5">
        <span className="panel-title">Running now</span>
        {activeLine !== null && (
          <span className="text-ink-muted font-mono text-[11px] tabular-nums">
            line {activeLine}
          </span>
        )}
      </div>
      <div className="min-h-0 flex-1">
        <CodePanel source={source} activeLine={activeLine} />
      </div>
    </div>
  );
}

/**
 * On a phone, the one line that is running — and the rest a tap away.
 *
 * A phone has room for the drawing, the sentence and one line of code. The listing used to be a
 * tab there too, which meant the choice was the drawing or the code, never both; this keeps the
 * line that caused the current frame in view and opens the listing underneath when asked.
 */
export function CodeLine({ source, activeLine }: Props) {
  const [open, setOpen] = useState(false);
  const lines = sourceLines(source);
  const text = activeLine === null ? null : (lines[activeLine - 1] ?? null);
  return (
    <div className="card shrink-0 overflow-hidden lg:hidden">
      <button
        type="button"
        className="tap flex min-h-[48px] w-full items-center gap-2.5 px-3 py-2.5 text-left"
        aria-expanded={open}
        aria-controls="code-sheet"
        data-testid="code-line"
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        <span
          className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[11.5px] font-bold tabular-nums"
          style={{ background: 'var(--color-code-line)' }}
          aria-hidden="true"
        >
          {activeLine ?? '—'}
        </span>
        <code className="min-w-0 flex-1 truncate font-mono text-[12.5px]">
          {text ?? 'The whole listing'}
        </code>
        <svg
          viewBox="0 0 24 24"
          width="15"
          height="15"
          fill="none"
          stroke="var(--color-ink-muted)"
          strokeWidth="2.4"
          className={'shrink-0 transition-transform ' + (open ? 'rotate-180' : '')}
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div id="code-sheet" className="border-border h-[260px] border-t">
          <CodePanel source={source} activeLine={activeLine} />
        </div>
      )}
    </div>
  );
}
