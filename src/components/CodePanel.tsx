import { Highlight, themes } from 'prism-react-renderer';
import { useEffect, useRef } from 'react';
import { usePrefersDark } from '@/hooks/usePrefersDark';

interface Props {
  source: string;
  activeLine: number | null;
}

export function CodePanel({ source, activeLine }: Props) {
  const dark = usePrefersDark();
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
          className={`${className} m-0 h-full overflow-auto p-3 text-[13px] leading-5`}
          style={{ ...style, background: 'transparent' }}
          data-testid="code-panel"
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
                <span className="text-ink-muted w-7 shrink-0 select-none text-right pr-3 tabular-nums">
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
