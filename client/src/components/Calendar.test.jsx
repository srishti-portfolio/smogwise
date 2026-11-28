import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../setupTests.js';
import { Calendar } from './Calendar.jsx';

function ControlledCalendar({ onSelect = () => {}, loggedDays }) {
  const [month, setMonth] = useState(new Date(2026, 10, 1));
  const [selected, setSelected] = useState('2026-11-22');
  return (
    <Calendar
      month={month}
      onMonthChange={setMonth}
      selected={selected}
      onSelect={(iso) => {
        setSelected(iso);
        onSelect(iso);
      }}
      todayIso="2026-11-22"
      loggedDays={loggedDays}
    />
  );
}

describe('Calendar', () => {
  it('marks today, the selected day and days with logged actions', () => {
    render(<ControlledCalendar loggedDays={new Set(['2026-11-20'])} />);
    expect(screen.getByLabelText('Month')).toHaveDisplayValue('November');
    expect(screen.getByLabelText('Year')).toHaveDisplayValue('2026');
    const today = screen.getByRole('button', { name: /22 November 2026, today/ });
    expect(today).toHaveAttribute('aria-current', 'date');
    expect(today).toHaveAttribute('aria-pressed', 'true');
    expect(today).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('button', { name: /20 November 2026, actions logged/ })).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('button', { name: /23 November 2026, upcoming/ })).toBeInTheDocument();
  });

  it('supports arrow-key and page navigation with a single tab stop', async () => {
    const user = userEvent.setup();
    render(<ControlledCalendar />);
    const today = screen.getByRole('button', { name: /22 November 2026/ });
    today.focus();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: /23 November 2026/ })).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('button', { name: /16 November 2026/ })).toHaveFocus();

    await user.keyboard('{PageDown}');
    expect(screen.getByLabelText('Month')).toHaveDisplayValue('December');
    expect(screen.getByRole('button', { name: /16 December 2026/ })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: /16 December 2026/ })).toHaveAttribute('aria-pressed', 'true');

    await user.keyboard('{x}'); // ignored
    expect(screen.getByRole('button', { name: /16 December 2026/ })).toHaveFocus();
  });

  it('changes month with the arrow buttons and keeps a valid tab stop', async () => {
    const user = userEvent.setup();
    render(<ControlledCalendar />);
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByLabelText('Month')).toHaveDisplayValue('October');
    expect(screen.getByRole('button', { name: /^Thursday, 1 October 2026$/ })).toHaveAttribute('tabindex', '0');
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByLabelText('Month')).toHaveDisplayValue('December');
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByLabelText('Year')).toHaveDisplayValue('2027');
  });

  it('jumps to any month and year from the dropdowns', async () => {
    const user = userEvent.setup();
    render(<ControlledCalendar />);
    expect(screen.getByLabelText('Year').querySelectorAll('option')).toHaveLength(7); // 2021 to 2027

    await user.selectOptions(screen.getByLabelText('Month'), 'March');
    expect(screen.getByRole('button', { name: /^Sunday, 1 March 2026$/ })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Year'), '2024');
    expect(screen.getByRole('button', { name: /^Friday, 1 March 2024$/ })).toHaveAttribute('tabindex', '0');
    expect(screen.getByText('March 2024')).toBeInTheDocument(); // announced to screen readers

    // Same month number in another year must still move the tab stop into the visible grid.
    await user.selectOptions(screen.getByLabelText('Year'), '2026');
    expect(screen.getByRole('button', { name: /^Sunday, 1 March 2026$/ })).toHaveAttribute('tabindex', '0');
  });
});

describe('Calendar selection', () => {
  it('reports the chosen day as an ISO date', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<ControlledCalendar onSelect={onSelect} />);
    await user.click(screen.getByRole('button', { name: /^Tuesday, 10 November 2026$/ }));
    expect(onSelect).toHaveBeenCalledWith('2026-11-10');
    expect(screen.getByRole('button', { name: /^Tuesday, 10 November 2026$/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('pads Monday-first weeks with dimmed days from neighbouring months', () => {
    const { container } = render(<ControlledCalendar />);
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
    const outside = container.querySelectorAll('.calendar__day.is-outside');
    expect(outside.length).toBeGreaterThan(0);
    expect(outside[0]).toHaveAccessibleName(/October 2026/);
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = render(<ControlledCalendar loggedDays={new Set(['2026-11-20'])} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
