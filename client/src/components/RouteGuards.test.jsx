import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PageLoader, ProtectedRoute, PublicOnlyRoute } from './RouteGuards.jsx';
import { ApiProvider } from '../context/ApiContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { anonymousApi, createFakeApi, LocationProbe } from '../testUtils.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import SignupPage from '../pages/SignupPage.jsx';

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

describe('route guards (authorization)', () => {
  it('sends anonymous visitors from protected pages to sign in', async () => {
    renderAuth({ entry: '/' });
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session');
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'));
  });

  it('sends signed-in users away from the login page', async () => {
    renderAuth({ api: createFakeApi(), entry: '/login' });
    expect(await screen.findByRole('heading', { name: 'Home screen' })).toBeInTheDocument();
  });
});

describe('PageLoader', () => {
  it('announces loading with a default or custom label', () => {
    const { rerender } = render(<PageLoader />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    rerender(<PageLoader label="Checking your session…" />);
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session…');
  });
});

describe('ProtectedRoute and PublicOnlyRoute', () => {
  it('shows the protected page to a signed-in user', async () => {
    renderAuth({ api: createFakeApi(), entry: '/you' });
    expect(await screen.findByRole('heading', { name: 'You screen' })).toBeInTheDocument();
  });

  it('shows the sign-in page to a signed-out visitor after checking the session', async () => {
    renderAuth({ entry: '/login' });
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session');
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('lets anyone read the privacy policy', async () => {
    const { api } = renderAuth({ entry: '/privacy' });
    expect(screen.getByRole('heading', { name: 'Privacy' })).toBeInTheDocument();
    await waitFor(() => expect(api.me).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 0))); // let the session check settle
  });
});
