import { Highlight, themes, type PrismTheme } from 'prism-react-renderer';
import { useEffect, useRef } from 'react';
import { useTheme } from '@/hooks/useTheme';

/**
 * Syntax colours the shipped themes cannot make readable here, and what they are drawn as
 * instead. Each keeps the hue the theme was going for and takes it far enough to pass AA.
 *
 * Two things make this longer than a theme override usually is. The panel is tinted on the line
 * the playback is pointing at, which costs every colour on that line some contrast; and several
 * of these were already marginal before the tint — VS Light's `attr-name` is pure red, 4.00:1 on
 * plain white. The first pass at this fixed Night Owl's comment against the untinted panel only,
 * reaching 5.4:1 there and 3.66:1 on the highlight, which is how a half-fix looks when nobody
 * measures the other half.
 *
 * `tests/theme/contrast.test.ts` measures every token of both themes against both backgrounds,
 * and asserts each override replaces a colour that genuinely fails, so an unnecessary one cannot
 * quietly accumulate here.
 */
export const CODE_OVERRIDES_DARK: Readonly<Record<string, string>> = {
  // 3.69:1 on the panel, 2.48:1 on the highlight.
  comment: '#9ab3b3',
  // Passed on the panel at 5.74:1 and failed on the highlight at 3.86:1.
  boolean: '#ff8fa2',
};

export const CODE_OVERRIDES_LIGHT: Readonly<Record<string, string>> = {
  // 4.60:1 on the panel — over the line by a hair, and 4.19:1 on the highlight.
  number: '#066944',
  // 4.59:1 and 4.18:1. Type annotations, so it is on nearly every line of every page.
  'class-name': '#1f6b80',
  // Pure red: 4.00:1 on plain white, so this one never passed anywhere.
  'attr-name': '#c20000',
};

/** Kept as its own name because it is the oldest of these and tests refer to it directly. */
export const CODE_COMMENT_DARK = CODE_OVERRIDES_DARK.comment ?? '';

function withOverrides(theme: PrismTheme, overrides: Readonly<Record<string, string>>): PrismTheme {
  return {
    ...theme,
    styles: theme.styles.map((entry) => {
      const hit = Object.keys(overrides).find((type) => entry.types.includes(type));
      const colour = hit === undefined ? undefined : overrides[hit];
      return colour === undefined ? entry : { ...entry, style: { ...entry.style, color: colour } };
    }),
  };
}

const darkTheme: PrismTheme = withOverrides(themes.nightOwl, CODE_OVERRIDES_DARK);
const lightTheme: PrismTheme = withOverrides(themes.vsLight, CODE_OVERRIDES_LIGHT);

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
      theme={dark ? darkTheme : lightTheme}
    >
      {({ className, style, tokens, getLineProps, getTokenProps }) => (
        <pre
          className={`${className} scroll-thin m-0 h-full overflow-auto py-3 pr-3 pl-1 font-mono text-[13px] leading-5`}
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
                className={`${lineProps.className ?? ''} flex rounded-[3px] px-1`}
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
