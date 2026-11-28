import { useEffect, useId, useRef, useState } from 'react';
import {
  addMonths,
  dateForKey,
  formatLongDate,
  formatMonth,
  fromISODate,
  isSameMonth,
  MONTH_NAMES,
  monthGrid,
  startOfMonth,
  toISODate,
  WEEKDAYS,
  yearOptions,
} from '../lib/calendar.js';
import { ChevronIcon } from './Icons.jsx';

/**
 * Month calendar with a single tab stop (roving tabindex): arrow keys move
 * between days, PageUp/PageDown change month, Enter/Space selects. Month and
 * year can also be picked directly from dropdowns.
 */
export function Calendar({ month, onMonthChange, selected, onSelect, todayIso, loggedDays = new Set() }) {
  const labelId = useId();
  const gridRef = useRef(null);
  const [focusIso, setFocusIso] = useState(selected);
  const shouldFocus = useRef(false);
  const weeks = monthGrid(month.getFullYear(), month.getMonth());

  // Keep the roving tab stop inside the visible month (and year).
  useEffect(() => {
    if (!isSameMonth(fromISODate(focusIso), month)) {
      setFocusIso(selected && isSameMonth(fromISODate(selected), month) ? selected : toISODate(month));
    }
  }, [month, focusIso, selected]);

  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    gridRef.current?.querySelector(`[data-iso="${focusIso}"]`)?.focus();
  }, [focusIso, month]);

  function onKeyDown(event, date) {
    const next = dateForKey(event.key, date);
    if (!next) return;
    event.preventDefault();
    shouldFocus.current = true;
    const nextIso = toISODate(next);
    if (!isSameMonth(next, month)) onMonthChange(startOfMonth(next));
    setFocusIso(nextIso);
  }

  return (
    <div className="calendar">
      <div className="calendar__header">
        <button
          type="button"
          className="icon-btn"
          onClick={() => onMonthChange(addMonths(month, -1))}
          aria-label="Previous month"
        >
          <ChevronIcon direction="left" />
        </button>
        <div className="calendar__pickers">
          <label htmlFor={`${labelId}-month`} className="sr-only">
            Month
          </label>
          <select
            id={`${labelId}-month`}
            className="calendar__select"
            value={month.getMonth()}
            onChange={(e) => onMonthChange(new Date(month.getFullYear(), Number(e.target.value), 1))}
          >
            {MONTH_NAMES.map((name, index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
          <label htmlFor={`${labelId}-year`} className="sr-only">
            Year
          </label>
          <select
            id={`${labelId}-year`}
            className="calendar__select"
            value={month.getFullYear()}
            onChange={(e) => onMonthChange(new Date(Number(e.target.value), month.getMonth(), 1))}
          >
            {yearOptions(fromISODate(todayIso).getFullYear(), month.getFullYear()).map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => onMonthChange(addMonths(month, 1))}
          aria-label="Next month"
        >
          <ChevronIcon />
        </button>
      </div>

      <p id={labelId} className="sr-only" aria-live="polite">
        {formatMonth(month)}
      </p>
      <table className="calendar__grid" aria-labelledby={labelId} aria-describedby={`${labelId}-help`} ref={gridRef}>
        <thead>
          <tr>
            {WEEKDAYS.map((day) => (
              <th key={day.short} scope="col">
                <abbr title={day.long}>{day.short.slice(0, 2)}</abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0].iso}>
              {week.map((day) => {
                const isToday = day.iso === todayIso;
                const isSelected = day.iso === selected;
                const isFuture = day.iso > todayIso;
                const logged = loggedDays.has(day.iso);
                const label = [formatLongDate(day.date), isToday && 'today', logged && 'actions logged', isFuture && 'upcoming']
                  .filter(Boolean)
                  .join(', ');
                return (
                  <td key={day.iso}>
                    <button
                      type="button"
                      data-iso={day.iso}
                      className={[
                        'calendar__day',
                        !day.inMonth && 'is-outside',
                        isToday && 'is-today',
                        isSelected && 'is-selected',
                        isFuture && 'is-future',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      tabIndex={day.iso === focusIso ? 0 : -1}
                      aria-label={label}
                      aria-current={isToday ? 'date' : undefined}
                      aria-pressed={isSelected}
                      onClick={() => onSelect(day.iso)}
                      onKeyDown={(event) => onKeyDown(event, day.date)}
                    >
                      {day.date.getDate()}
                      {logged && <span className="calendar__dot" aria-hidden="true" />}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p id={`${labelId}-help`} className="calendar__help">
        Pick a month and year above, or use arrow keys to move between days · Page Up/Down changes month
      </p>
    </div>
  );
}
