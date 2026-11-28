import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { focusFirstError, FormAlert, PasswordField, TextField } from '../components/Fields.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useDocumentTitle } from '../lib/hooks.js';
import { errorsFromApi, validateSignup } from '../lib/validation.js';
import { AuthLayout } from './AuthLayout.jsx';

export default function SignupPage() {
  useDocumentTitle('Create account');
  const { signup } = useAuth();
  const navigate = useNavigate();
  const formRef = useRef(null);
  const [values, setValues] = useState({ username: '', email: '', password: '', acceptPrivacy: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key) => (e) =>
    setValues((v) => ({ ...v, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    const found = validateSignup(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return focusFirstError(formRef.current, found);

    setSubmitting(true);
    try {
      await signup({
        username: values.username.trim(),
        email: values.email.trim(),
        password: values.password,
        acceptPrivacy: true,
      });
      navigate('/', { replace: true });
    } catch (err) {
      const { fields, form } = errorsFromApi(err);
      setErrors(fields);
      setFormError(form);
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <h1 className="auth__title">Create your account</h1>
      <p className="auth__subtitle">Free, private, and built for smog season.</p>
      <form ref={formRef} className="stack" onSubmit={onSubmit} noValidate>
        <TextField
          label="Username"
          name="username"
          autoComplete="username"
          value={values.username}
          onChange={set('username')}
          error={errors.username}
          hint="3–30 characters: letters, numbers, dots, dashes or underscores."
          required
        />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          onChange={set('email')}
          error={errors.email}
          required
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="new-password"
          value={values.password}
          onChange={set('password')}
          error={errors.password}
          showChecklist
          required
        />
        <div className="field">
          <label className="check">
            <input
              type="checkbox"
              name="acceptPrivacy"
              checked={values.acceptPrivacy}
              onChange={set('acceptPrivacy')}
              aria-invalid={errors.acceptPrivacy ? true : undefined}
              aria-describedby={errors.acceptPrivacy ? 'privacy-error' : undefined}
            />
            <span className="check__label">
              I have read and accept the{' '}
              <Link to="/privacy" target="_blank" rel="noopener noreferrer">
                privacy policy<span className="sr-only"> (opens in a new tab)</span>
              </Link>
              .
            </span>
          </label>
          {errors.acceptPrivacy && (
            <p id="privacy-error" className="field__error">
              <span aria-hidden="true">! </span>
              {errors.acceptPrivacy}
            </p>
          )}
        </div>
        <FormAlert>{formError}</FormAlert>
        <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className="auth__switch">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
