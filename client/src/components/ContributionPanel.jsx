import { useEffect, useId, useRef, useState } from 'react';
import { formatLongDate, fromISODate } from '../lib/calendar.js';
import { FormAlert } from './Fields.jsx';
import { PlusIcon, TrashIcon } from './Icons.jsx';

/**
 * One day's clean-air log: tick AI-suggested actions, add your own with "+",
 * then save. Remount with a new `key` when the day or saved data changes.
 */
export function ContributionPanel({ day, saved = [], suggestions = [], suggestionsLoading, isFuture, onSave }) {
  const savedAi = saved.filter((c) => c.source === 'ai');
  const [checked, setChecked] = useState(() => new Set(savedAi.map((c) => c.label)));
  const [custom, setCustom] = useState(() => saved.filter((c) => c.source === 'custom').map((c) => c.label));
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState({ state: 'idle', message: null });
  const inputRef = useRef(null);
  const addId = useId();

  // Move focus into the new field right after the user presses "Add your own".
  useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);

  // Saved AI actions stay visible even if today's suggestions differ.
  const aiOptions = [
    ...suggestions,
    ...savedAi.filter((c) => !suggestions.some((s) => s.label === c.label)).map((c) => ({ label: c.label, impact: c.impact })),
  ];
  const total = checked.size + custom.length;

  function toggle(label) {
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
    setStatus({ state: 'idle', message: null });
  }

  function addCustom(event) {
    event.preventDefault();
    const label = draft.trim();
    if (label.length < 2) {
      setStatus({ state: 'error', message: 'Describe your action in at least 2 characters.' });
      return;
    }
    const exists = [...custom, ...checked].some((l) => l.toLowerCase() === label.toLowerCase());
    if (exists) {
      setStatus({ state: 'error', message: 'That action is already on your list.' });
      return;
    }
    setCustom((list) => [...list, label]);
    setDraft('');
    setStatus({ state: 'idle', message: null });
    inputRef.current?.focus();
  }

  async function save() {
    const items = [
      ...aiOptions.filter((o) => checked.has(o.label)).map((o) => ({ label: o.label, source: 'ai', impact: o.impact ?? null })),
      ...custom.map((label) => ({ label, source: 'custom' })),
    ];
    setStatus({ state: 'saving', message: null });
    try {
      await onSave(day, items);
      setStatus({ state: 'saved', message: `Saved ${items.length} action${items.length === 1 ? '' : 's'} for this day.` });
    } catch (err) {
      setStatus({ state: 'error', message: err.message });
    }
  }

  return (
    <section className="contrib" aria-labelledby={`${addId}-title`}>
      <h3 id={`${addId}-title`} className="contrib__title">
        {formatLongDate(fromISODate(day))}
      </h3>

      {isFuture ? (
        <p className="contrib__note">This day has not happened yet. Come back then to log what you did.</p>
      ) : (
        <>
          <fieldset className="contrib__group">
            <legend>Suggested by Smogwise</legend>
            {suggestionsLoading && aiOptions.length === 0 && <p role="status">Loading ideas…</p>}
            <ul className="contrib__options">
              {aiOptions.map((option) => (
                <li key={option.label}>
                  <label className="check">
                    <input type="checkbox" checked={checked.has(option.label)} onChange={() => toggle(option.label)} />
                    <span>
                      <span className="check__label">{option.label}</span>
                      {option.impact && <span className="check__impact">{option.impact}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>

          <fieldset className="contrib__group">
            <legend>Your own actions</legend>
            {custom.length > 0 && (
              <ul className="contrib__custom">
                {custom.map((label) => (
                  <li key={label}>
                    <span>{label}</span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Remove ${label}`}
                      onClick={() => setCustom((list) => list.filter((l) => l !== label))}
                    >
                      <TrashIcon />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {adding ? (
              <form className="inline-form" onSubmit={addCustom}>
                <label htmlFor={addId} className="sr-only">
                  Describe something you did that Smogwise did not suggest
                </label>
                <input
                  id={addId}
                  ref={inputRef}
                  className="field__input"
                  value={draft}
                  maxLength={120}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="e.g. Fixed the draught under the front door"
                />
                <button type="submit" className="btn btn--secondary">
                  Add
                </button>
              </form>
            ) : (
              <button type="button" className="btn btn--dashed" onClick={() => setAdding(true)}>
                <PlusIcon /> Add your own
              </button>
            )}
          </fieldset>

          <div className="contrib__footer">
            <p className="contrib__count">
              <strong>{total}</strong> action{total === 1 ? '' : 's'} selected
            </p>
            <button type="button" className="btn btn--primary" onClick={save} disabled={status.state === 'saving'}>
              {status.state === 'saving' ? 'Saving…' : 'Save contribution'}
            </button>
          </div>
          <FormAlert tone={status.state === 'error' ? 'error' : 'success'}>{status.message}</FormAlert>
        </>
      )}
    </section>
  );
}
