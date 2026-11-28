import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { focusFirstError, FormAlert, PasswordField, TextField } from '../components/Fields.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useDocumentTitle } from '../lib/hooks.js';
import { errorsFromApi, validateLogin } from '../lib/validation.js';
import { AuthLayout } from './AuthLayout.jsx';

/**
 * Only same-app paths are honoured, preventing open redirects. Rejects
 * protocol-relative ("//evil") and backslash ("/\evil") forms that browsers
 * treat as another origin.
 */
export function safeRedirect(path) {
  return typeof path === 'string' && /^\/(?![/\\])/.test(path) ? path : '/';
}

export default function LoginPage() {
  useDocumentTitle('Sign in');
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const formRef = useRef(null);
  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const notice = location.state?.notice;

  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    const found = validateLogin(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return focusFirstError(formRef.current, found);

    setSubmitting(true);
    try {
      await login({ email: values.email.trim(), password: values.password });
      navigate(safeRedirect(location.state?.from?.pathname), { replace: true });
    } catch (err) {
      const { fields, form } = errorsFromApi(err);
      setErrors(fields);
      setFormError(form);
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <h1 className="auth__title">Welcome back</h1>
      <p className="auth__subtitle">Sign in to see today’s air and your plan.</p>
      <FormAlert tone="success">{notice}</FormAlert>
      <form ref={formRef} className="stack" onSubmit={onSubmit} noValidate>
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
          autoComplete="current-password"
          value={values.password}
          onChange={set('password')}
          error={errors.password}
          required
        />
        <FormAlert>{formError}</FormAlert>
        <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="auth__switch">
        New to Smogwise? <Link to="/signup">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
