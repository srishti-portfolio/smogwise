import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import * as Icons from './Icons.jsx';

const { Logo, ChevronIcon, ...plainIcons } = Icons;

describe('icons', () => {
  it.each(Object.keys(plainIcons))('%s is decorative and hidden from screen readers', (name) => {
    const Icon = plainIcons[name];
    const { container } = render(<Icon />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg).toHaveAttribute('stroke', 'currentColor');
  });

  it('points the chevron right by default and flips it for "left"', () => {
    const { container, rerender } = render(<ChevronIcon />);
    expect(container.querySelector('svg').style.transform).toBe('');
    rerender(<ChevronIcon direction="left" />);
    expect(container.querySelector('svg').style.transform).toBe('rotate(180deg)');
  });
});

describe('Logo', () => {
  it('shows the mark with the Smogwise wordmark', () => {
    const { container } = render(<Logo />);
    expect(screen.getByText('Smogwise')).toHaveClass('logo__word');
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('uses the brand palette: burnt amber sun, sage and concrete haze', () => {
    const { container } = render(<Logo />);
    const fills = [...container.querySelectorAll('svg [fill]')].map((el) => el.getAttribute('fill'));
    expect(fills).toEqual(expect.arrayContaining(['#CC5500', '#9CAF88', '#A7A7A7']));
  });

  it('can hide the wordmark', () => {
    render(<Logo withWordmark={false} />);
    expect(screen.queryByText('Smogwise')).not.toBeInTheDocument();
  });
});
