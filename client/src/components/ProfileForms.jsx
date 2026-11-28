import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApi } from '../context/ApiContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { resizeImage } from '../lib/image.js';
import { errorsFromApi, validateEmail, validateNewPassword, validateUsername } from '../lib/validation.js';
import { Avatar } from './AppShell.jsx';
import { FormAlert, PasswordField, TextField } from './Fields.jsx';


function useFormStatus() {
  const [status, setStatus] = useState({ state: 'idle', message: null, fields: {} });
  return {
    status,
    saving: () => setStatus({ state: 'saving', message: null, fields: {} }),
    saved: (message) => setStatus({ state: 'saved', message, fields: {} }),
    failed: (fields, message = null) => setStatus({ state: 'error', message, fields }),
    fromError: (err) => {
      const { fields, form } = errorsFromApi(err);
      setStatus({ state: 'error', message: form, fields });
    },
  };
}

export function AvatarPicker({ resize = resizeImage }) {
  const api = useApi();
  const { user, updateUser } = useAuth();
  const inputId = useId();
  const [state, setState] = useState({ busy: false, error: null, message: null });

  async function save(avatar, message) {
    setState({ busy: true, error: null, message: null });
    try {
      const { user: updated } = await api.updateProfile({ avatar });
      updateUser(updated);
      setState({ busy: false, error: null, message });
    } catch (err) {
      setState({ busy: false, error: err.message, message: null });
    }
  }

  async function onFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      await save(await resize(file), 'Profile picture updated.');
    } catch (err) {
      setState({ busy: false, error: err.message, message: null });
    }
  }

  return (
    <div className="avatar-picker">
      <Avatar user={user} size={88} />
      <div className="avatar-picker__actions">
        <label htmlFor={inputId} className="btn btn--secondary btn--file">
          {user.avatar ? 'Change photo' : 'Add a photo'}
          <input
            id={inputId}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={onFile}
            disabled={state.busy}
          />
        </label>
        {user.avatar && (
          <button type="button" className="btn btn--ghost" onClick={() => save(null, 'Profile picture removed.')} disabled={state.busy}>
            Remove
          </button>
        )}
        <p className="field__hint">Resized to 256 px on your device; location metadata is stripped.</p>
      </div>
      <FormAlert>{state.error}</FormAlert>
      <FormAlert tone="success">{state.message}</FormAlert>
    </div>
  );
}

export function ProfileForm() {
  const api = useApi();
  const { user, updateUser } = useAuth();
  const [values, setValues] = useState({ username: user.username, email: user.email, currentPassword: '' });
  const form = useFormStatus();
  const emailChanged = values.email.trim().toLowerCase() !== user.email;
  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    const fields = {};
    const usernameError = validateUsername(values.username);
    const emailError = validateEmail(values.email);
    if (usernameError) fields.username = usernameError;
    if (emailError) fields.email = emailError;
    if (emailChanged && !values.currentPassword) fields.currentPassword = 'Enter your password to change your email.';
    if (Object.keys(fields).length) return form.failed(fields);

    const changes = {};
    if (values.username.trim() !== user.username) changes.username = values.username.trim();
    if (emailChanged) Object.assign(changes, { email: values.email.trim(), currentPassword: values.currentPassword });
    if (!Object.keys(changes).length) return form.saved('Nothing to change.');

    form.saving();
    try {
      const { user: updated } = await api.updateProfile(changes);
      updateUser(updated);
      setValues({ username: updated.username, email: updated.email, currentPassword: '' });
      form.saved('Profile saved.');
    } catch (err) {
      form.fromError(err);
    }
  }

  const { fields } = form.status;
  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <TextField label="Name" name="username" autoComplete="username" value={values.username} onChange={set('username')} error={fields.username} />
      <TextField label="Email" name="email" type="email" autoComplete="email" value={values.email} onChange={set('email')} error={fields.email} />
      {emailChanged && (
        <PasswordField
          label="Current password"
          name="currentPassword"
          autoComplete="current-password"
          value={values.currentPassword}
          onChange={set('currentPassword')}
          error={fields.currentPassword}
          hint="Required to change the email on your account."
        />
      )}
      <FormAlert>{form.status.state === 'error' ? form.status.message : null}</FormAlert>
      <FormAlert tone="success">{form.status.state === 'saved' ? form.status.message : null}</FormAlert>
      <button type="submit" className="btn btn--primary" disabled={form.status.state === 'saving'}>
        {form.status.state === 'saving' ? 'Saving…' : 'Save profile'}
      </button>
    </form>
  );
}

const SENSITIVE = [
  { value: 'children', label: 'Young children' },
  { value: 'elderly', label: 'Older adults' },
  { value: 'respiratory', label: 'Asthma or lung condition' },
  { value: 'pregnant', label: 'Pregnancy' },
];
const COMMUTES = [
  ['', 'Prefer not to say'],
  ['walk', 'Walking'],
  ['cycle', 'Cycling'],
  ['transit', 'Bus or metro'],
  ['two_wheeler', 'Motorbike or scooter'],
  ['car', 'Car'],
  ['remote', 'I work from home'],
];
const FUELS = [
  ['', 'Prefer not to say'],
  ['lpg', 'LPG gas'],
  ['electric', 'Electric or induction'],
  ['biomass', 'Wood, coal or dung'],
];

export function LifestyleForm() {
  const api = useApi();
  const { user, updateUser } = useAuth();
  const initial = user.lifestyle ?? {};
  const [sensitive, setSensitive] = useState(new Set(initial.sensitive ?? []));
  const [commute, setCommute] = useState(initial.commute ?? '');
  const [cooking, setCooking] = useState(initial.cooking ?? '');
  const [hasPurifier, setHasPurifier] = useState(Boolean(initial.hasPurifier));
  const form = useFormStatus();
  const commuteId = useId();
  const cookingId = useId();

  function toggle(value) {
    setSensitive((current) => {
      const next = new Set(current);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  }

  async function onSubmit(event) {
    event.preventDefault();
    const lifestyle = { sensitive: [...sensitive], hasPurifier };
    if (commute) lifestyle.commute = commute;
    if (cooking) lifestyle.cooking = cooking;
    form.saving();
    try {
      const { user: updated } = await api.updateProfile({ lifestyle });
      updateUser(updated);
      form.saved('Household profile saved. New guidance will be tailored to it.');
    } catch (err) {
      form.fromError(err);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <fieldset className="check-group">
        <legend>Who in your household needs extra care?</legend>
        {SENSITIVE.map((option) => (
          <label key={option.value} className="check">
            <input type="checkbox" checked={sensitive.has(option.value)} onChange={() => toggle(option.value)} />
            <span className="check__label">{option.label}</span>
          </label>
        ))}
      </fieldset>
      <div className="grid-2">
        <div className="field">
          <label className="field__label" htmlFor={commuteId}>
            Usual commute
          </label>
          <select id={commuteId} className="field__input" value={commute} onChange={(e) => setCommute(e.target.value)}>
            {COMMUTES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor={cookingId}>
            Cooking fuel
          </label>
          <select id={cookingId} className="field__input" value={cooking} onChange={(e) => setCooking(e.target.value)}>
            {FUELS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label className="check">
        <input type="checkbox" checked={hasPurifier} onChange={(e) => setHasPurifier(e.target.checked)} />
        <span className="check__label">We have an air purifier at home</span>
      </label>
      <FormAlert>{form.status.state === 'error' ? form.status.message : null}</FormAlert>
      <FormAlert tone="success">{form.status.state === 'saved' ? form.status.message : null}</FormAlert>
      <button type="submit" className="btn btn--primary" disabled={form.status.state === 'saving'}>
        {form.status.state === 'saving' ? 'Saving…' : 'Save household'}
      </button>
    </form>
  );
}

export function PasswordForm() {
  const api = useApi();
  const { updateUser } = useAuth();
  const [values, setValues] = useState({ currentPassword: '', newPassword: '' });
  const form = useFormStatus();
  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    const fields = {};
    if (!values.currentPassword) fields.currentPassword = 'Enter your current password.';
    const newError = validateNewPassword(values.newPassword);
    if (newError) fields.newPassword = newError;
    else if (values.newPassword === values.currentPassword) fields.newPassword = 'Choose a password you have not used here.';
    if (Object.keys(fields).length) return form.failed(fields);

    form.saving();
    try {
      const { user } = await api.changePassword(values);
      updateUser(user);
      setValues({ currentPassword: '', newPassword: '' });
      form.saved('Password changed. Other devices have been signed out.');
    } catch (err) {
      form.fromError(err);
    }
  }

  const { fields } = form.status;
  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <PasswordField label="Current password" name="currentPassword" autoComplete="current-password" value={values.currentPassword} onChange={set('currentPassword')} error={fields.currentPassword} />
      <PasswordField label="New password" name="newPassword" autoComplete="new-password" value={values.newPassword} onChange={set('newPassword')} error={fields.newPassword} showChecklist />
      <FormAlert>{form.status.state === 'error' ? form.status.message : null}</FormAlert>
      <FormAlert tone="success">{form.status.state === 'saved' ? form.status.message : null}</FormAlert>
      <button type="submit" className="btn btn--primary" disabled={form.status.state === 'saving'}>
        {form.status.state === 'saving' ? 'Updating…' : 'Change password'}
      </button>
    </form>
  );
}

export function AccountSection() {
  const api = useApi();
  const { logout, clear } = useAuth();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  async function onDelete(event) {
    event.preventDefault();
    if (!password) return setError('Enter your password to confirm.');
    setBusy(true);
    setError(null);
    try {
      await api.deleteAccount(password);
      clear();
      navigate('/login', { replace: true, state: { notice: 'Your account and all its data were deleted.' } });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <p>
        Read how we handle your data in our <Link to="/privacy">privacy policy</Link>.
      </p>
      <div className="row">
        <button type="button" className="btn btn--secondary" onClick={onLogout}>
          Log out
        </button>
        {!confirming && (
          <button type="button" className="btn btn--danger-ghost" onClick={() => setConfirming(true)}>
            Delete account
          </button>
        )}
      </div>
      {confirming && (
        <form className="danger-zone" onSubmit={onDelete}>
          <p>
            <strong>This permanently deletes</strong> your profile, chats and clean-air log. It cannot be undone.
          </p>
          <PasswordField
            label="Confirm with your password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={error}
          />
          <div className="row">
            <button type="submit" className="btn btn--danger" disabled={busy}>
              {busy ? 'Deleting…' : 'Permanently delete my account'}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
