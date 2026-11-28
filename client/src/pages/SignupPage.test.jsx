import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { ProtectedRoute, PublicOnlyRoute } from '../components/RouteGuards.jsx';
import { ApiProvider } from '../context/ApiContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { axe } from '../setupTests.js';
import { anonymousApi, LocationProbe } from '../testUtils.jsx';
import LoginPage from './LoginPage.jsx';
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

describe('SignupPage', () => {
  it('asks for username, email and password with a live checklist and eye toggle', async () => {
    const { user } = renderAuth({ entry: '/signup' });
    expect(await screen.findByLabelText('Username')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    const password = screen.getByLabelText('Password', { selector: 'input' });
    expect(screen.getByRole('button', { name: 'Show password' })).toBeInTheDocument();

    await user.type(password, 'abc1');
    expect(screen.getByText(/Includes a number/)).toHaveTextContent('(met)');
    expect(screen.getByText(/At least 8 characters/)).toHaveTextContent('(not yet met)');
  });

  it('requires accepting the privacy policy', async () => {
    const { api, user } = renderAuth({ entry: '/signup' });
    await user.type(await screen.findByLabelText('Username'), 'meera_k');
    await user.type(screen.getByLabelText('Email'), 'meera@example.com');
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'cleanAir2026!');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('Please accept the privacy policy to continue.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toHaveFocus();
    expect(api.signup).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: /privacy policy/ })).toHaveAttribute('target', '_blank');
  });

  it('creates the account and enters the app', async () => {
    const { api, user } = renderAuth({ entry: '/signup' });
    await user.type(await screen.findByLabelText('Username'), ' meera_k ');
    await user.type(screen.getByLabelText('Email'), 'meera@example.com');
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'cleanAir2026!');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(api.signup).toHaveBeenCalledWith({
      username: 'meera_k',
      email: 'meera@example.com',
      password: 'cleanAir2026!',
      acceptPrivacy: true,
    });
    expect(await screen.findByRole('heading', { name: 'Home screen' })).toBeInTheDocument();
  });

  it('shows server field errors inline', async () => {
    const api = anonymousApi({
      signup: vi.fn(async () =>
        Promise.reject(new ApiError(409, 'That email is already registered.', [{ field: 'email', message: 'That email is already registered.' }])),
      ),
    });
    const { user } = renderAuth({ api, entry: '/signup' });
    await user.type(await screen.findByLabelText('Username'), 'meera_k');
    await user.type(screen.getByLabelText('Email'), 'meera@example.com');
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'cleanAir2026!');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('That email is already registered.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('has no detectable accessibility violations', async () => {
    renderAuth({ entry: '/signup' });
    await screen.findByRole('heading', { name: 'Create your account' });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
