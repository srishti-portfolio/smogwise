import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ContributionPanel } from './ContributionPanel.jsx';
import { axe } from '../setupTests.js';
import { ACTIONS } from '../testUtils.jsx';

describe('ContributionPanel', () => {
  it('lets the user tick AI ideas, add their own with +, and save', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(async () => {});
    render(<ContributionPanel day="2026-11-22" suggestions={ACTIONS} onSave={onSave} />);

    await user.click(screen.getByRole('checkbox', { name: /Took the metro/ }));
    await user.click(screen.getByRole('button', { name: /Add your own/ }));
    const input = screen.getByLabelText(/did not suggest/);
    expect(input).toHaveFocus();
    await user.type(input, 'Fixed the door draught{Enter}');
    expect(screen.getByText('Fixed the door draught')).toBeInTheDocument();
    expect(screen.getByText('actions selected', { exact: false })).toHaveTextContent('2 actions selected');

    await user.click(screen.getByRole('button', { name: 'Save contribution' }));
    expect(onSave).toHaveBeenCalledWith('2026-11-22', [
      { label: 'Took the metro instead of driving', source: 'ai', impact: 'About 2 kg CO₂ avoided.' },
      { label: 'Fixed the door draught', source: 'custom' },
    ]);
    expect(await screen.findByRole('status')).toHaveTextContent('Saved 2 actions for this day.');
  });

  it('validates custom entries and allows removing them', async () => {
    const user = userEvent.setup();
    render(<ContributionPanel day="2026-11-22" suggestions={ACTIONS} onSave={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /Add your own/ }));
    const input = screen.getByLabelText(/did not suggest/);

    await user.type(input, 'x{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('at least 2 characters');

    await user.clear(input);
    await user.type(input, 'Walked to work{Enter}');
    await user.type(input, 'walked to WORK{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('already on your list');

    await user.click(screen.getByRole('button', { name: 'Remove Walked to work' }));
    expect(screen.queryByText('Walked to work')).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Composted leaves/ }));
    await user.click(screen.getByRole('checkbox', { name: /Composted leaves/ }));
    expect(screen.getByText('actions selected', { exact: false })).toHaveTextContent('0 actions selected');
  });

  it('restores saved entries, including AI actions no longer suggested', () => {
    render(
      <ContributionPanel
        day="2026-11-20"
        suggestions={ACTIONS}
        saved={[
          { id: '1', day: '2026-11-20', label: 'Skipped firecrackers', source: 'ai', impact: 'Less PM.' },
          { id: '2', day: '2026-11-20', label: 'Planted a hedge', source: 'custom', impact: null },
        ]}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByRole('checkbox', { name: /Skipped firecrackers/ })).toBeChecked();
    expect(screen.getByText('Planted a hedge')).toBeInTheDocument();
    expect(screen.getByText('actions selected', { exact: false })).toHaveTextContent('2 actions selected');
  });

  it('reports save failures and blocks future days', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(async () => Promise.reject(new Error('Could not save.')));
    const { rerender } = render(<ContributionPanel day="2026-11-22" suggestions={[]} suggestionsLoading onSave={onSave} />);
    expect(screen.getByText('Loading ideas…')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save contribution' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save.');

    rerender(<ContributionPanel key="future" day="2026-11-30" isFuture onSave={onSave} />);
    expect(screen.getByText(/has not happened yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save contribution' })).not.toBeInTheDocument();
  });
});

describe('ContributionPanel details', () => {
  it('uses the singular for one action and shows progress while saving', async () => {
    const user = userEvent.setup();
    let finish;
    const onSave = vi.fn(() => new Promise((resolve) => (finish = resolve)));
    render(<ContributionPanel day="2026-11-22" suggestions={ACTIONS} onSave={onSave} />);
    await user.click(screen.getByRole('checkbox', { name: /Composted leaves/ }));
    expect(screen.getByText('action selected', { exact: false })).toHaveTextContent('1 action selected');

    await user.click(screen.getByRole('button', { name: 'Save contribution' }));
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    finish();
    expect(await screen.findByRole('status')).toHaveTextContent('Saved 1 action for this day.');
  });

  it('shows the impact of each suggested action and the date as a heading', () => {
    render(<ContributionPanel day="2026-11-22" suggestions={ACTIONS} onSave={vi.fn()} />);
    expect(screen.getByRole('heading', { name: /22 November 2026/ })).toBeInTheDocument();
    expect(screen.getByText('About 2 kg CO₂ avoided.')).toBeInTheDocument();
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = render(<ContributionPanel day="2026-11-22" suggestions={ACTIONS} onSave={vi.fn()} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
