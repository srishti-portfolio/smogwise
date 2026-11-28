import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ApiProvider } from '../context/ApiContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { axe } from '../setupTests.js';
import { createFakeApi, USER } from '../testUtils.jsx';
import { AppShell, Avatar } from './AppShell.jsx';

function renderShell(route = '/', api = createFakeApi()) {
  render(
    <ApiProvider api={api}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/" element={<h1>Home page</h1>} />
              <Route path="/assistant" element={<h1>Assistant page</h1>} />
              <Route path="/you" element={<h1>You page</h1>} />
              <Route path="/privacy" element={<h1>Privacy page</h1>} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </ApiProvider>,
  );
  return userEvent.setup();
}

describe('Avatar', () => {
  it('shows the first letter of the username when there is no photo', () => {
    const { container } = render(<Avatar user={USER} size={40} />);
    const initial = container.querySelector('.avatar--initial');
    expect(initial).toHaveTextContent('M');
    expect(initial).toHaveAttribute('aria-hidden', 'true');
    expect(initial).toHaveStyle({ width: '40px', height: '40px' });
  });

  it('falls back to a question mark without a user', () => {
    const { container } = render(<Avatar user={null} />);
    expect(container).toHaveTextContent('?');
  });

  it('shows the uploaded photo as a decorative image', () => {
    const { container } = render(<Avatar user={{ ...USER, avatar: 'data:image/png;base64,AAAA' }} size={88} />);
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('src', 'data:image/png;base64,AAAA');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('width', '88');
  });
});

describe('AppShell', () => {
  it('shows the Home, Assistant and You tabs and marks the current one', async () => {
    renderShell('/assistant');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Home', 'Assistant', 'You']);
    expect(within(nav).getByRole('link', { name: 'Assistant' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
    expect(await screen.findByRole('heading', { name: 'Assistant page' })).toBeInTheDocument();
  });

  it('offers a skip link to the main content', async () => {
    renderShell();
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    await screen.findByRole('link', { name: /signed in as meera_k/ });
  });

  it('links to the profile and names the signed-in user', async () => {
    renderShell();
    expect(await screen.findByRole('link', { name: 'Your profile, signed in as meera_k' })).toHaveAttribute('href', '/you');
  });

  it('moves focus to the new page after navigation, but not on first load', async () => {
    const user = renderShell();
    const main = screen.getByRole('main');
    expect(main).not.toHaveFocus();
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'You' }));
    expect(await screen.findByRole('heading', { name: 'You page' })).toBeInTheDocument();
    expect(main).toHaveFocus();
  });

  it('shows the medical disclaimer and privacy policy link in the footer', async () => {
    renderShell();
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent(/not medical advice/);
    expect(within(footer).getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy');
    await screen.findByRole('link', { name: /signed in as meera_k/ });
  });

  it('has no detectable accessibility violations', async () => {
    renderShell();
    await screen.findByRole('link', { name: /signed in as meera_k/ });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
