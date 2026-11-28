export function SourceNote({ source }) {
  if (!source) return null;
  return (
    <p className={`source-note source-note--${source}`}>
      {source === 'gemini'
        ? 'Written by Gemini for your air and household.'
        : 'Offline guidance: the AI is unavailable, so these are our evidence-based defaults.'}
    </p>
  );
}

/** Numbered recommendations, each with an explicit "impact" line. */
export function SuggestionList({ items, label }) {
  return (
    <ol className="suggestions" aria-label={label}>
      {items.map((item, index) => (
        <li key={item.title} className="suggestion">
          <span className="suggestion__index" aria-hidden="true">
            {String(index + 1).padStart(2, '0')}
          </span>
          <div className="suggestion__body">
            <h3 className="suggestion__title">{item.title}</h3>
            <p className="suggestion__detail">{item.detail}</p>
            <p className="suggestion__impact">
              <span className="suggestion__impact-label">Impact</span>
              {item.impact}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function SuggestionSkeleton({ rows = 3, label }) {
  return (
    <div className="skeleton" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="skeleton__row" aria-hidden="true" />
      ))}
    </div>
  );
}

const CHOICES = [
  { mode: 'indoor', title: 'Staying in', hint: 'Keep indoor air clean and home emissions low' },
  { mode: 'outdoor', title: 'Heading out', hint: 'Route, timing, transport and mask advice' },
];

export function PlanChooser({ mode, onChoose, disabled }) {
  return (
    <div className="choices" role="group" aria-labelledby="plan-heading">
      {CHOICES.map((choice) => (
        <button
          key={choice.mode}
          type="button"
          className="choice"
          aria-pressed={mode === choice.mode}
          onClick={() => onChoose(choice.mode)}
          disabled={disabled}
        >
          <span className="choice__title">{choice.title}</span>
          <span className="choice__hint">{choice.hint}</span>
        </button>
      ))}
    </div>
  );
}
