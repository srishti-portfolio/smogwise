import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { axe } from '../setupTests.js';
import NotFoundPage from './NotFoundPage.jsx';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/no-such-page']}>
      <NotFoundPage />
    </MemoryRouter>,
  );
}

describe('NotFoundPage', () => {
  it('explains the page is missing and links back home', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'This page is lost in the haze' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/');
  });

  it('sets a descriptive document title', () => {
    renderPage();
    expect(document.title).toBe('Page not found · Smogwise');
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = renderPage();
    expect(await axe(container)).toHaveNoViolations();
  });
});
