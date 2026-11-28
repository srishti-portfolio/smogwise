// Mirrors the server rules for instant feedback. The server remains the authority.

const USERNAME_RE = /^[A-Za-z0-9_.-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function passwordChecks(password = '') {
  return [
    { id: 'length', label: 'At least 8 characters', met: password.length >= 8 },
    { id: 'letter', label: 'Includes a letter', met: /[A-Za-z]/.test(password) },
    { id: 'number', label: 'Includes a number', met: /\d/.test(password) },
    { id: 'special', label: 'Includes a special character (! @ # $ …)', met: /[^A-Za-z0-9]/.test(password) },
  ];
}

const PASSWORD_FIXES = {
  length: 'Use at least 8 characters.',
  letter: 'Add at least one letter.',
  number: 'Add at least one number.',
  special: 'Add a special character, such as ! @ # or $.',
};

export function validateUsername(value = '') {
  const v = value.trim();
  if (!v) return 'Choose a username.';
  if (v.length < 3) return 'Username must be at least 3 characters.';
  if (v.length > 30) return 'Username must be at most 30 characters.';
  if (!USERNAME_RE.test(v)) return 'Use letters, numbers, dots, dashes or underscores.';
  return null;
}

export function validateEmail(value = '') {
  const v = value.trim();
  if (!v) return 'Enter your email address.';
  if (v.length > 254 || !EMAIL_RE.test(v)) return 'Enter a valid email address, like name@example.com.';
  return null;
}

export function validateNewPassword(value = '') {
  if (!value) return 'Create a password.';
  if (value.length > 128) return 'Password must be at most 128 characters.';
  const unmet = passwordChecks(value).find((check) => !check.met);
  return unmet ? PASSWORD_FIXES[unmet.id] : null;
}

const compact = (errors) => Object.fromEntries(Object.entries(errors).filter(([, v]) => v));

export function validateSignup({ username, email, password, acceptPrivacy }) {
  return compact({
    username: validateUsername(username),
    email: validateEmail(email),
    password: validateNewPassword(password),
    acceptPrivacy: acceptPrivacy ? null : 'Please accept the privacy policy to continue.',
  });
}

export function validateLogin({ email, password }) {
  return compact({
    email: validateEmail(email),
    password: password ? null : 'Enter your password.',
  });
}

/** Maps API field errors onto form fields; falls back to a form-level message. */
export function errorsFromApi(error) {
  const fields = {};
  for (const detail of error?.details ?? []) {
    if (detail.field && !fields[detail.field]) fields[detail.field] = detail.message;
  }
  return { fields, form: Object.keys(fields).length ? null : error?.message ?? 'Something went wrong.' };
}
