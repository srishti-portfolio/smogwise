import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatMessage, parseBlocks } from './format.jsx';

describe('formatMessage', () => {
  it('splits paragraphs, bullet and numbered lists, and strips headings', () => {
    expect(parseBlocks('## Today\nIntro\n- one\n- two\n1. first\n2) second\n\nOutro')).toEqual([
      { type: 'p', text: 'Today' },
      { type: 'p', text: 'Intro' },
      { type: 'ul', items: ['one', 'two'] },
      { type: 'ol', items: ['first', 'second'] },
      { type: 'p', text: 'Outro' },
    ]);
    expect(parseBlocks()).toEqual([]);
  });

  it('renders bold text as <strong> and never interprets HTML', () => {
    const { container } = render(<div>{formatMessage('Use **N95** masks\n- <img src=x onerror=alert(1)>')}</div>);
    expect(screen.getByText('N95').tagName).toBe('STRONG');
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
  });
});
