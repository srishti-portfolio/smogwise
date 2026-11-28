import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { axe } from '../setupTests.js';
import { AuthLayout } from './AuthLayout.jsx';

function renderLayout() {
  return render(
    <MemoryRouter>
      <AuthLayout>
        <h1>Welcome back</h1>
      </AuthLayout>
    </MemoryRouter>,
  );
}

describe('AuthLayout', () => {
  it('puts the form content inside the main landmark', () => {
    renderLayout();
    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main');
    expect(within(main).getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('explains the product with three pollution facts', () => {
    renderLayout();
    const aside = screen.getByRole('complementary');
    expect(aside).toHaveTextContent(/Smog season,\s*handled together\./);
    const facts = within(aside).getAllByRole('listitem');
    expect(facts).toHaveLength(3);
    expect(facts[0]).toHaveTextContent('2.5 µm');
    expect(facts[2]).toHaveTextContent(/never stored/);
  });

  it('links to the privacy policy before sign-in', () => {
    renderLayout();
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy');
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = renderLayout();
    expect(await axe(container)).toHaveNoViolations();
  });
});
