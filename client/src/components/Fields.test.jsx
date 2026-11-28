import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { focusFirstError, FormAlert, PasswordChecklist, PasswordField, TextField } from './Fields.jsx';

describe('PasswordField', () => {
  it('toggles password visibility with the eye button', async () => {
    const user = userEvent.setup();
    render(<PasswordField label="Password" value="secret12" onChange={() => {}} />);
    const input = screen.getByLabelText('Password', { selector: 'input' });
    const toggle = screen.getByRole('button', { name: 'Show password' });

    expect(input).toHaveAttribute('type', 'password');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(input).toHaveAttribute('type', 'text');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(toggle).toHaveAttribute('title', 'Hide password');
    await user.click(toggle);
    expect(input).toHaveAttribute('type', 'password');
  });

  it('links hints, checklist and errors to the input for screen readers', () => {
    render(<PasswordField label="New password" value="abc" onChange={() => {}} hint="Pick something long" error="Too short" showChecklist />);
    const input = screen.getByLabelText('New password', { selector: 'input' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/Pick something long.*Too short/);
    expect(screen.getByText(/At least 8 characters/)).toHaveTextContent('(not yet met)');
    expect(screen.getByText(/Includes a letter/)).toHaveTextContent('(met)');
  });

  it('renders plain text fields without optional messages', () => {
    render(<TextField label="Email" value="" onChange={() => {}} />);
    const input = screen.getByLabelText('Email');
    expect(input).not.toHaveAttribute('aria-describedby');
    expect(input).not.toHaveAttribute('aria-invalid');
  });
});

describe('TextField', () => {
  it('links the hint and error to the input', () => {
    render(<TextField label="Email" value="x" onChange={() => {}} hint="We never share it." error="Enter a valid email." />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('We never share it. Enter a valid email.') // the ! marker is aria-hidden;
  });

  it('forwards its ref to the input and passes through attributes', () => {
    const ref = createRef();
    render(<TextField ref={ref} label="Name" id="name" name="username" value="" onChange={() => {}} className="wide" />);
    expect(ref.current).toBe(screen.getByLabelText('Name'));
    expect(ref.current).toHaveAttribute('id', 'name');
    expect(ref.current).toHaveAttribute('name', 'username');
    expect(ref.current.closest('.field')).toHaveClass('wide');
  });
});

describe('PasswordChecklist', () => {
  it('marks every rule as met for a strong password', () => {
    render(<PasswordChecklist id="rules" password="cleanAir2026!" />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(4);
    for (const item of items) expect(item).toHaveTextContent('(met)');
  });

  it('requires a special character', () => {
    render(<PasswordChecklist id="rules" password="cleanAir2026" />);
    expect(screen.getByText(/special character/)).toHaveTextContent('(not yet met)');
  });
});

describe('FormAlert', () => {
  it('renders nothing without a message', () => {
    const { container } = render(<FormAlert>{null}</FormAlert>);
    expect(container).toBeEmptyDOMElement();
  });

  it('interrupts for errors but announces successes politely', () => {
    const { rerender } = render(<FormAlert>Something failed.</FormAlert>);
    expect(screen.getByRole('alert')).toHaveTextContent('Something failed.');
    rerender(<FormAlert tone="success">Saved.</FormAlert>);
    expect(screen.getByRole('status')).toHaveTextContent('Saved.');
  });
});

describe('focusFirstError', () => {
  it('moves focus to the first field with an error', () => {
    const { container } = render(
      <form>
        <label>
          Email <input name="email" />
        </label>
        <label>
          Password <input name="password" />
        </label>
      </form>,
    );
    focusFirstError(container.querySelector('form'), { password: 'Required', email: 'Required' });
    expect(screen.getByLabelText(/Password/)).toHaveFocus();
  });

  it('does nothing without errors or a form', () => {
    expect(() => focusFirstError(null, { email: 'x' })).not.toThrow();
    expect(() => focusFirstError(document.createElement('form'), {})).not.toThrow();
  });
});
