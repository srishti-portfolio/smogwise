import { forwardRef, useId, useState } from 'react';
import { passwordChecks } from '../lib/validation.js';
import { EyeIcon, EyeOffIcon } from './Icons.jsx';

function describedBy(...ids) {
  const joined = ids.filter(Boolean).join(' ');
  return joined || undefined;
}

function FieldMessages({ hintId, hint, errorId, error }) {
  return (
    <>
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="field__error">
          <span aria-hidden="true">! </span>
          {error}
        </p>
      )}
    </>
  );
}

export const TextField = forwardRef(function TextField(
  { label, error, hint, id: idProp, className = '', ...inputProps },
  ref,
) {
  const generated = useId();
  const id = idProp ?? generated;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={`field ${className}`}>
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <input
        ref={ref}
        id={id}
        className="field__input"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hintId, errorId)}
        {...inputProps}
      />
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
});

/** Password input with a show/hide toggle placed inside the field, on the right. */
export const PasswordField = forwardRef(function PasswordField(
  { label, error, hint, id: idProp, showChecklist = false, value = '', ...inputProps },
  ref,
) {
  const generated = useId();
  const id = idProp ?? generated;
  const [visible, setVisible] = useState(false);
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const checklistId = showChecklist ? `${id}-checklist` : undefined;

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className="field__password">
        <input
          ref={ref}
          id={id}
          type={visible ? 'text' : 'password'}
          className="field__input"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(hintId, checklistId, errorId)}
          autoCapitalize="none"
          spellCheck={false}
          {...inputProps}
        />
        <button
          type="button"
          className="field__toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label="Show password"
          aria-pressed={visible}
          aria-controls={id}
          title={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>
      {showChecklist && <PasswordChecklist id={checklistId} password={value} />}
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
});

export function PasswordChecklist({ id, password }) {
  return (
    <ul id={id} className="checklist" aria-label="Password requirements">
      {passwordChecks(password).map((check) => (
        <li key={check.id} className={check.met ? 'is-met' : undefined}>
          <span aria-hidden="true">{check.met ? '✓' : '·'}</span> {check.label}
          <span className="sr-only">{check.met ? ' (met)' : ' (not yet met)'}</span>
        </li>
      ))}
    </ul>
  );
}

export function FormAlert({ children, tone = 'error' }) {
  if (!children) return null;
  return (
    <p className={`form-alert form-alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </p>
  );
}

/** Focuses the first invalid field in a form after validation. */
export function focusFirstError(form, errors) {
  const first = Object.keys(errors)[0];
  if (!first || !form) return;
  form.querySelector(`[name="${first}"]`)?.focus();
}
