import { Highlight, themes } from 'prism-react-renderer';
import { useEffect, useRef } from 'react';
import { useTheme } from '@/hooks/useTheme';

interface Props {
  source: string;
  activeLine: number | null;
}

export function CodePanel({ source, activeLine }: Props) {
  const { resolvedDark: dark } = useTheme();
  const activeRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (activeLine === null) return;
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeLine]);
  return (
    <Highlight
      code={source.replace(/\n$/, '')}
      language="tsx"
      theme={dark ? themes.nightOwl : themes.vsLight}
    >
      {({ className, style, tokens, getLineProps, getTokenProps }) => (
        <pre
          className={`${className} scroll-thin m-0 h-full overflow-auto py-3 pr-3 pl-1 font-mono text-[12.5px] leading-5`}
          style={{ ...style, background: 'transparent', fontFamily: 'var(--font-mono)' }}
          data-testid="code-panel"
          // The listing scrolls, so it needs to be reachable and scrollable from the keyboard,
          // and the arrows and Home/End that scroll it must not also drive the playback.
          tabIndex={0}
          data-shortcuts="off"
          role="region"
          aria-label="Source code"
        >
          {tokens.map((line, i) => {
            const active = activeLine === i + 1;
            const lineProps = getLineProps({ line });
            return (
              <div
                key={i}
                {...lineProps}
                ref={active ? activeRef : undefined}
                className={`${lineProps.className ?? ''} flex rounded px-1`}
                style={active ? { background: 'var(--color-code-line)' } : undefined}
                data-active={active ? 'true' : undefined}
              >
                <span className="text-ink-muted w-8 shrink-0 pr-3 text-right text-[11px] tabular-nums select-none">
                  {i + 1}
                </span>
                <span className="whitespace-pre">
                  {line.map((token, k) => (
                    <span key={k} {...getTokenProps({ token })} />
                  ))}
                </span>
              </div>
            );
          })}
        </pre>
      )}
    </Highlight>
  );
}
