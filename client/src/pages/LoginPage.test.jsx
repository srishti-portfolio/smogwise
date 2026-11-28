import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { ProtectedRoute, PublicOnlyRoute } from '../components/RouteGuards.jsx';
import { ApiProvider } from '../context/ApiContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { axe } from '../setupTests.js';
import { anonymousApi, LocationProbe } from '../testUtils.jsx';
import LoginPage, { safeRedirect } from './LoginPage.jsx';
import SignupPage from './SignupPage.jsx';

function renderAuth({ api = anonymousApi(), entry = '/login' } = {}) {
  render(
    <ApiProvider api={api}>
      <MemoryRouter initialEntries={[entry]}>
        <AuthProvider>
          <Routes>
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
            </Route>
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<h1>Home screen</h1>} />
              <Route path="/you" element={<h1>You screen</h1>} />
            </Route>
            <Route path="/privacy" element={<h1>Privacy</h1>} />
          </Routes>
          <LocationProbe />
        </AuthProvider>
      </MemoryRouter>
    </ApiProvider>,
  );
  return { api, user: userEvent.setup() };
}

describe('LoginPage', () => {
  it('validates fields and moves focus to the first problem', async () => {
    const { api, user } = renderAuth();
    await user.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(api.login).not.toHaveBeenCalled();
  });

  it('signs in and goes to Home', async () => {
    const { api, user } = renderAuth();
    await user.type(await screen.findByLabelText('Email'), '  meera@example.com ');
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'cleanAir2026!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(api.login).toHaveBeenCalledWith({ email: 'meera@example.com', password: 'cleanAir2026!' });
    expect(await screen.findByRole('heading', { name: 'Home screen' })).toBeInTheDocument();
  });

  it('shows a generic error for bad credentials', async () => {
    const api = anonymousApi({ login: vi.fn(async () => Promise.reject(new ApiError(401, 'Email or password is incorrect.'))) });
    const { user } = renderAuth({ api });
    await user.type(await screen.findByLabelText('Email'), 'meera@example.com');
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'wrongpass1');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('returns to the page the user originally requested', async () => {
    const api = anonymousApi();
    const { user } = renderAuth({ api, entry: '/you' });
    await user.type(await screen.findByLabelText('Email'), 'meera@example.com');
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'cleanAir2026!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'You screen' })).toBeInTheDocument();
  });

  it('has no detectable accessibility violations', async () => {
    renderAuth();
    await screen.findByRole('heading', { name: 'Welcome back' });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});

describe('open-redirect protection', () => {
  it.each([
    ['/you', '/you'],
    ['/assistant/c1', '/assistant/c1'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['https://evil.example', '/'],
    [undefined, '/'],
    [42, '/'],
  ])('safeRedirect(%j) → %s', (input, expected) => {
    expect(safeRedirect(input)).toBe(expected);
  });

  it('ignores protocol-relative "from" paths', async () => {
    const api = anonymousApi();
    const user = userEvent.setup();
    render(
      <ApiProvider api={api}>
        <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: { pathname: '//evil.example' } } }]}>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/" element={<h1>Home screen</h1>} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </ApiProvider>,
    );
    await user.type(screen.getByLabelText('Email'), 'meera@example.com');
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'cleanAir2026!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'Home screen' })).toBeInTheDocument();
  });

  it('shows a notice passed from account deletion', async () => {
    render(
      <ApiProvider api={anonymousApi()}>
        <MemoryRouter initialEntries={[{ pathname: '/login', state: { notice: 'Your account was deleted.' } }]}>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </MemoryRouter>
      </ApiProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Your account was deleted.');
    await act(async () => {}); // let the session check settle
  });
});
