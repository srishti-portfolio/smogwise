import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../setupTests.js';
import { SUGGESTIONS } from '../testUtils.jsx';
import { PlanChooser, SourceNote, SuggestionList, SuggestionSkeleton } from './Suggestions.jsx';

describe('SourceNote', () => {
  it('credits Gemini when the AI wrote the advice', () => {
    render(<SourceNote source="gemini" />);
    expect(screen.getByText('Written by Gemini for your air and household.')).toHaveClass('source-note--gemini');
  });

  it('is honest when offline guidance is shown instead', () => {
    render(<SourceNote source="fallback" />);
    expect(screen.getByText(/Offline guidance/)).toHaveClass('source-note--fallback');
  });

  it('renders nothing without a source', () => {
    const { container } = render(<SourceNote />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('SuggestionList', () => {
  it('numbers each suggestion and states its impact', () => {
    render(<SuggestionList items={SUGGESTIONS} label="Today's suggestions" />);
    const list = screen.getByRole('list', { name: "Today's suggestions" });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByRole('heading', { level: 3, name: 'Wear a sealed N95' })).toBeInTheDocument();
    expect(items[0]).toHaveTextContent('01');
    expect(items[0]).toHaveTextContent('Check the seal.');
    expect(items[0]).toHaveTextContent('ImpactFilters 95% of PM2.5.');
    expect(items[1]).toHaveTextContent('02');
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = render(<SuggestionList items={SUGGESTIONS} label="Suggestions" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('SuggestionSkeleton', () => {
  it('announces loading politely and draws placeholder rows', () => {
    const { container } = render(<SuggestionSkeleton rows={4} label="Loading suggestions" />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading suggestions');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(container.querySelectorAll('.skeleton__row')).toHaveLength(4);
  });

  it('defaults to three rows', () => {
    const { container } = render(<SuggestionSkeleton label="Loading" />);
    expect(container.querySelectorAll('.skeleton__row')).toHaveLength(3);
  });
});

describe('PlanChooser', () => {
  function renderChooser(props = {}) {
    const onChoose = vi.fn();
    const utils = render(
      <section>
        <h2 id="plan-heading">Indoors or going out?</h2>
        <PlanChooser mode={null} onChoose={onChoose} {...props} />
      </section>,
    );
    return { ...utils, onChoose, user: userEvent.setup() };
  }

  it('offers both plans as toggle buttons in a labelled group', async () => {
    const { user, onChoose } = renderChooser();
    expect(screen.getByRole('group', { name: 'Indoors or going out?' })).toBeInTheDocument();
    const indoor = screen.getByRole('button', { name: /Staying in/ });
    const outdoor = screen.getByRole('button', { name: /Heading out/ });
    expect(indoor).toHaveAttribute('aria-pressed', 'false');
    expect(outdoor).toHaveAttribute('aria-pressed', 'false');
    await user.click(outdoor);
    expect(onChoose).toHaveBeenCalledWith('outdoor');
  });

  it('marks the chosen plan and can be disabled while loading', () => {
    renderChooser({ mode: 'indoor', disabled: true });
    expect(screen.getByRole('button', { name: /Staying in/ })).toHaveAttribute('aria-pressed', 'true');
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = renderChooser({ mode: 'outdoor' });
    expect(await axe(container)).toHaveNoViolations();
  });
});
