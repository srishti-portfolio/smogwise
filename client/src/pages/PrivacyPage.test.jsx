import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../App.jsx';
import { ApiProvider } from '../context/ApiContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { PRIVACY_UPDATED } from './PrivacyPage.jsx';
import { axe } from '../setupTests.js';
import { anonymousApi, createFakeApi, LocationProbe } from '../testUtils.jsx';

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

describe('PrivacyPage', () => {
  it('is public and explains data, location, AI, cookies and deletion', async () => {
    renderApp('/privacy', anonymousApi());
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy policy' })).toBeInTheDocument();
    expect(screen.getByText(`Last updated ${PRIVACY_UPDATED}`)).toBeInTheDocument();
    for (const heading of ['What we collect', 'Your location', 'AI processing', 'Cookies', 'Your choices and rights']) {
      expect(screen.getByRole('heading', { level: 2, name: heading })).toBeInTheDocument();
    }
    expect(screen.getByText(/do not save your location to our database/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('navigation', { name: 'On this page' })).toBeInTheDocument();
  });

  it('links signed-in users back to their account', async () => {
    renderApp('/privacy');
    expect(await screen.findByRole('link', { name: 'Back to your account' })).toHaveAttribute('href', '/you');
  });

  it('has no detectable accessibility violations', async () => {
    renderApp('/privacy', anonymousApi());
    await screen.findByRole('heading', { level: 1, name: 'Privacy policy' });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
