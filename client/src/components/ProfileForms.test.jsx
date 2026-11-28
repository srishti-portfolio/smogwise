import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { axe } from '../setupTests.js';
import { createFakeApi, renderWithApp, USER } from '../testUtils.jsx';
import { AccountSection, AvatarPicker, LifestyleForm, PasswordForm, ProfileForm } from './ProfileForms.jsx';

describe('AvatarPicker', () => {
  const file = new File(['x'], 'me.png', { type: 'image/png' });

  it('resizes and uploads a profile picture, then allows removing it', async () => {
    const user = userEvent.setup();
    const api = createFakeApi();
    const resize = vi.fn(async () => 'data:image/jpeg;base64,AAAA');
    renderWithApp(<AvatarPicker resize={resize} />, { api });

    await user.upload(await screen.findByLabelText('Add a photo'), file);
    expect(resize).toHaveBeenCalledWith(file);
    expect(api.updateProfile).toHaveBeenCalledWith({ avatar: 'data:image/jpeg;base64,AAAA' });
    expect(await screen.findByText('Profile picture updated.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(api.updateProfile).toHaveBeenLastCalledWith({ avatar: null });
    expect(await screen.findByText('Profile picture removed.')).toBeInTheDocument();
  });

  it('reports resize and upload errors', async () => {
    const user = userEvent.setup();
    const api = createFakeApi({ updateProfile: vi.fn(async () => Promise.reject(new ApiError(400, 'Image is too large.'))) });
    const resize = vi.fn().mockRejectedValueOnce(new Error('Please choose a PNG, JPEG or WebP image.')).mockResolvedValueOnce('data:x');
    renderWithApp(<AvatarPicker resize={resize} />, { api });
    const input = await screen.findByLabelText('Add a photo');

    await user.upload(input, file);
    expect(await screen.findByText(/PNG, JPEG or WebP/)).toBeInTheDocument();
    await user.upload(input, file);
    expect(await screen.findByText('Image is too large.')).toBeInTheDocument();
  });
});

describe('ProfileForm', () => {
  it('starts with the current name and email, asking for the password only when the email changes', async () => {
    const user = userEvent.setup();
    renderWithApp(<ProfileForm />);
    expect(await screen.findByLabelText('Name')).toHaveValue(USER.username);
    const email = screen.getByLabelText('Email');
    expect(email).toHaveValue(USER.email);
    expect(screen.queryByLabelText('Current password', { selector: 'input' })).not.toBeInTheDocument();

    await user.type(email, 'x');
    const password = screen.getByLabelText('Current password', { selector: 'input' });
    expect(password).toHaveAccessibleDescription(/Required to change the email/);
  });
});

describe('LifestyleForm', () => {
  it('pre-fills the saved household profile', async () => {
    const lifestyle = { sensitive: ['elderly'], commute: 'transit', cooking: 'electric', hasPurifier: true };
    renderWithApp(<LifestyleForm />, { api: createFakeApi({ me: vi.fn(async () => ({ user: { ...USER, lifestyle } })) }) });
    expect(await screen.findByRole('checkbox', { name: 'Older adults' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Young children' })).not.toBeChecked();
    expect(screen.getByLabelText('Usual commute')).toHaveDisplayValue('Bus or metro');
    expect(screen.getByLabelText('Cooking fuel')).toHaveDisplayValue('Electric or induction');
    expect(screen.getByRole('checkbox', { name: /air purifier/ })).toBeChecked();
  });

  it('copes with users who never filled it in', async () => {
    renderWithApp(<LifestyleForm />, { api: createFakeApi({ me: vi.fn(async () => ({ user: { ...USER, lifestyle: null } })) }) });
    expect(await screen.findByLabelText('Usual commute')).toHaveDisplayValue('Prefer not to say');
  });
});

describe('PasswordForm', () => {
  it('shows the live password checklist for the new password', async () => {
    const user = userEvent.setup();
    renderWithApp(<PasswordForm />);
    await user.type(await screen.findByLabelText('New password', { selector: 'input' }), 'abc');
    const rules = screen.getByRole('list', { name: 'Password requirements' });
    expect(within(rules).getByText(/Includes a letter/)).toHaveTextContent('(met)');
    expect(within(rules).getByText(/special character/)).toHaveTextContent('(not yet met)');
  });
});

describe('AccountSection', () => {
  it('links to the privacy policy and hides the delete form until asked', async () => {
    const user = userEvent.setup();
    renderWithApp(<AccountSection />);
    expect(await screen.findByRole('link', { name: 'privacy policy' })).toHaveAttribute('href', '/privacy');
    expect(screen.queryByLabelText('Confirm with your password', { selector: 'input' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete account' }));
    expect(screen.getByText(/cannot be undone/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete account' })).not.toBeInTheDocument();
  });
});

describe('AvatarPicker with a photo', () => {
  it('offers to change or remove an existing photo', async () => {
    const api = createFakeApi({ me: vi.fn(async () => ({ user: { ...USER, avatar: 'data:image/png;base64,AAAA' } })) });
    renderWithApp(<AvatarPicker />, { api });
    expect(await screen.findByLabelText('Change photo')).toHaveAttribute('accept', 'image/png,image/jpeg,image/webp');
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = renderWithApp(<AvatarPicker />);
    await screen.findByLabelText('Add a photo');
    expect(await axe(container)).toHaveNoViolations();
  });
});
