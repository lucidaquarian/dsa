import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AuxiliaryPanel } from '@/components/AuxiliaryPanel';

describe('AuxiliaryPanel', () => {
  it('renders arrays as cells, text cursors as characters, and maps as pairs', () => {
    render(
      <AuxiliaryPanel
        auxiliary={{
          output: { kind: 'array', state: [3, 'empty'] },
          expression: { kind: 'map', state: { text: '([)', index: 1 } },
          result: { kind: 'map', state: { balanced: false, index: 2 } },
          empty: { kind: 'array', state: [] },
        }}
      />,
    );
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('empty', { selector: '.font-mono' })).toBeInTheDocument();
    expect(screen.getByText('[')).toBeInTheDocument();
    expect(screen.getByText('balanced =')).toBeInTheDocument();
    expect(screen.getByText('false')).toBeInTheDocument();
    expect(screen.getByText('(empty)')).toBeInTheDocument();
  });

  it('renders nothing when there is no auxiliary state', () => {
    const { container } = render(<AuxiliaryPanel auxiliary={{}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
