import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from './App.jsx';
import { ApiProvider } from './context/ApiContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { anonymousApi, createFakeApi, LocationProbe, USER } from './testUtils.jsx';

// Lazily loaded routes compile on first import; allow for a cold test worker.
const LAZY = { timeout: 5000 };

function renderApp(route, api = createFakeApi()) {
  render(
    <ApiProvider api={api}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <App />
          <LocationProbe />
        </AuthProvider>
      </MemoryRouter>
    </ApiProvider>,
  );
  return { api, user: userEvent.setup() };
}

describe('App routing and shell', () => {
  it('shows the Home, Assistant and You tabs with the current one marked', async () => {
    const { user } = renderApp('/');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');

    await user.click(within(nav).getByRole('link', { name: 'Assistant' }));
    expect(await screen.findByRole('heading', { name: 'Ask Smogwise' }, LAZY)).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Assistant' })).toHaveAttribute('aria-current', 'page');
    expect(document.title).toBe('Assistant · Smogwise');
    await waitFor(() => expect(screen.getByRole('main')).toHaveFocus());

    await user.click(within(nav).getByRole('link', { name: 'You' }));
    expect(await screen.findByRole('heading', { name: 'Clean-air log' }, LAZY)).toBeInTheDocument();
  });

  it('offers a skip link and a profile shortcut with an accessible name', async () => {
    renderApp('/');
    expect(await screen.findByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    expect(screen.getByRole('link', { name: `Your profile, signed in as ${USER.username}` })).toBeInTheDocument();
  });

  it('shows an uploaded avatar in the header', async () => {
    const api = createFakeApi({ me: async () => ({ user: { ...USER, avatar: 'data:image/jpeg;base64,AAAA' } }) });
    const { container } = render(
      <ApiProvider api={api}>
        <MemoryRouter initialEntries={['/']}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </MemoryRouter>
      </ApiProvider>,
    );
    await screen.findByRole('navigation', { name: 'Main' });
    expect(container.querySelector('img.avatar')).toHaveAttribute('src', 'data:image/jpeg;base64,AAAA');
  });

  it('redirects anonymous visitors to sign in and lazy-loads signup', async () => {
    const { user } = renderApp('/you', anonymousApi());
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Create an account' }));
    expect(await screen.findByRole('heading', { name: 'Create your account' }, LAZY)).toBeInTheDocument();
  });

  it('renders a 404 page for unknown routes', async () => {
    renderApp('/does-not-exist');
    expect(await screen.findByRole('heading', { name: 'This page is lost in the haze' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/');
  });
});
