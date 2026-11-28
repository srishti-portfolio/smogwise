import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { axe } from '../setupTests.js';
import { AIR, createFakeApi, renderWithApp, USER } from '../testUtils.jsx';
import YouPage from './YouPage.jsx';

const TODAY = new Date(2026, 10, 22); // Sunday 22 November 2026

function renderYou(api = createFakeApi()) {
  return { user: userEvent.setup(), ...renderWithApp(<YouPage today={TODAY} />, { api, route: '/you', path: '/you' }) };
}

describe('YouPage', () => {
  it('shows the calendar on today, AI ideas, and saves a contribution', async () => {
    const api = createFakeApi({
      listContributions: vi.fn(async () => ({
        contributions: [{ id: 'a', day: '2026-11-21', label: 'Composted leaves', source: 'ai', impact: null }],
      })),
    });
    const { user } = renderYou(api);

    expect(await screen.findByRole('heading', { level: 1, name: 'meera_k' })).toBeInTheDocument();
    // The month's log is requested by an effect after the first paint, so wait for it.
    await waitFor(() =>
      expect(api.listContributions).toHaveBeenCalledWith({ from: '2026-11-01', to: '2026-11-30' }, expect.any(AbortSignal)),
    );
    expect(await screen.findByRole('button', { name: /21 November 2026, actions logged/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Sunday.*22 November 2026/ })).toBeInTheDocument();

    const stats = screen.getByText('Day streak').closest('div');
    expect(within(stats).getByText('1')).toBeInTheDocument();

    await user.click(await screen.findByRole('checkbox', { name: /Took the metro/ }));
    await user.click(screen.getByRole('button', { name: 'Save contribution' }));
    await waitFor(() => expect(api.saveContributions).toHaveBeenCalledWith('2026-11-22', expect.any(Array)));
    expect(await screen.findByRole('button', { name: /22 November 2026, today, actions logged/ })).toBeInTheDocument();
  });

  it('switches days and loads other months', async () => {
    const api = createFakeApi();
    const { user } = renderYou(api);
    await user.click(await screen.findByRole('button', { name: /^Friday, 20 November 2026$/ }));
    expect(screen.getByRole('heading', { name: /Friday.*20 November 2026/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await waitFor(() =>
      expect(api.listContributions).toHaveBeenLastCalledWith({ from: '2026-10-01', to: '2026-10-31' }, expect.any(AbortSignal)),
    );
  });

  it('shows an error if the log cannot load', async () => {
    renderYou(createFakeApi({ listContributions: vi.fn(async () => Promise.reject(new ApiError(500, 'Log unavailable.'))) }));
    expect(await screen.findByText('Log unavailable.')).toBeInTheDocument();
  });

  it('updates the name, and requires the password to change email', async () => {
    const api = createFakeApi();
    const { user } = renderYou(api);
    const name = await screen.findByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'meera_2');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(api.updateProfile).toHaveBeenCalledWith({ username: 'meera_2' });
    expect(await screen.findByText('Profile saved.')).toBeInTheDocument();

    const email = screen.getByLabelText('Email');
    await user.clear(email);
    await user.type(email, 'new@example.com');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(screen.getByText('Enter your password to change your email.')).toBeInTheDocument();

    const profileForm = screen.getByRole('button', { name: 'Save profile' }).closest('form');
    await user.type(within(profileForm).getByLabelText('Current password', { selector: 'input' }), 'cleanAir2026!');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(api.updateProfile).toHaveBeenLastCalledWith({ email: 'new@example.com', currentPassword: 'cleanAir2026!' });
  });

  it('validates profile fields, reports no-op saves and server errors', async () => {
    const api = createFakeApi({
      updateProfile: vi.fn(async () =>
        Promise.reject(new ApiError(409, 'That username is already taken.', [{ field: 'username', message: 'That username is already taken.' }])),
      ),
    });
    const { user } = renderYou(api);
    await user.click(await screen.findByRole('button', { name: 'Save profile' }));
    expect(screen.getByText('Nothing to change.')).toBeInTheDocument();

    const name = screen.getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'x');
    const email = screen.getByLabelText('Email');
    await user.clear(email);
    await user.type(email, 'bad');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(screen.getByText('Username must be at least 3 characters.')).toBeInTheDocument();
    expect(screen.getByText(/valid email address/)).toBeInTheDocument();

    await user.clear(name);
    await user.type(name, 'taken_name');
    await user.clear(email);
    await user.type(email, USER.email);
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('That username is already taken.')).toBeInTheDocument();
  });

  it('saves the household profile used to tailor advice', async () => {
    const api = createFakeApi();
    const { user } = renderYou(api);
    await user.click(await screen.findByRole('checkbox', { name: 'Young children' }));
    await user.click(screen.getByRole('checkbox', { name: 'Asthma or lung condition' }));
    await user.click(screen.getByRole('checkbox', { name: 'Asthma or lung condition' }));
    await user.selectOptions(screen.getByLabelText('Usual commute'), 'car');
    await user.selectOptions(screen.getByLabelText('Cooking fuel'), 'biomass');
    await user.click(screen.getByRole('checkbox', { name: /air purifier/ }));
    await user.click(screen.getByRole('button', { name: 'Save household' }));
    expect(api.updateProfile).toHaveBeenCalledWith({
      lifestyle: { sensitive: ['children'], hasPurifier: true, commute: 'car', cooking: 'biomass' },
    });
    expect(await screen.findByText(/Household profile saved/)).toBeInTheDocument();
  });

  it('reports household save errors', async () => {
    const api = createFakeApi({ updateProfile: vi.fn(async () => Promise.reject(new ApiError(500, 'Save failed.'))) });
    const { user } = renderYou(api);
    await user.click(await screen.findByRole('button', { name: 'Save household' }));
    expect(await screen.findByText('Save failed.')).toBeInTheDocument();
  });

  it('changes the location and reloads the clean-air ideas for it', async () => {
    const lucknow = { name: 'Lucknow', region: 'Uttar Pradesh', country: 'India', lat: 26.85, lon: 80.95 };
    const api = createFakeApi({
      searchPlaces: vi.fn(async () => ({ places: [lucknow] })),
      getAir: vi.fn(async () => ({ ...AIR, location: { district: 'Lucknow', region: 'Uttar Pradesh', country: 'India' } })),
    });
    const { user } = renderYou(api);
    const section = (await screen.findByRole('heading', { name: 'Your location' })).closest('section');
    expect(section).toHaveTextContent('No location chosen yet');

    await user.type(within(section).getByLabelText('Search for a city'), 'Lucknow');
    await user.click(within(section).getByRole('button', { name: 'Search' }));
    await user.click(await within(section).findByRole('button', { name: /Lucknow\s*Uttar Pradesh, India/ }));

    expect(await within(section).findByText(/Location updated/)).toHaveTextContent('the air in Lucknow');
    await waitFor(() =>
      expect(api.getActions).toHaveBeenLastCalledWith({ lat: 26.85, lon: 80.95 }, expect.any(AbortSignal)),
    );
  });

  it('changes the password with validation', async () => {
    const api = createFakeApi();
    const { user } = renderYou(api);
    const form = (await screen.findByRole('button', { name: 'Change password' })).closest('form');
    await user.click(within(form).getByRole('button', { name: 'Change password' }));
    expect(within(form).getByText('Enter your current password.')).toBeInTheDocument();
    expect(within(form).getByText('Create a password.')).toBeInTheDocument();

    await user.type(within(form).getByLabelText('Current password', { selector: 'input' }), 'cleanAir2026!');
    await user.type(within(form).getByLabelText('New password', { selector: 'input' }), 'cleanAir2026!');
    await user.click(within(form).getByRole('button', { name: 'Change password' }));
    expect(within(form).getByText(/not used here/)).toBeInTheDocument();

    await user.clear(within(form).getByLabelText('New password', { selector: 'input' }));
    await user.type(within(form).getByLabelText('New password', { selector: 'input' }), 'evenCleaner99!');
    await user.click(within(form).getByRole('button', { name: 'Change password' }));
    expect(api.changePassword).toHaveBeenCalledWith({ currentPassword: 'cleanAir2026!', newPassword: 'evenCleaner99!' });
    expect(await within(form).findByText(/Other devices have been signed out/)).toBeInTheDocument();
  });

  it('shows a wrong current password inline', async () => {
    const api = createFakeApi({
      changePassword: vi.fn(async () =>
        Promise.reject(new ApiError(400, 'Your password is incorrect.', [{ field: 'currentPassword', message: 'Incorrect password.' }])),
      ),
    });
    const { user } = renderYou(api);
    const form = (await screen.findByRole('button', { name: 'Change password' })).closest('form');
    await user.type(within(form).getByLabelText('Current password', { selector: 'input' }), 'wrongPass1');
    await user.type(within(form).getByLabelText('New password', { selector: 'input' }), 'evenCleaner99!');
    await user.click(within(form).getByRole('button', { name: 'Change password' }));
    expect(await within(form).findByText('Incorrect password.')).toBeInTheDocument();
  });

  it('logs out', async () => {
    const api = createFakeApi();
    const { user } = renderYou(api);
    await user.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(api.logout).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'));
  });

  it('deletes the account only after password confirmation', async () => {
    const api = createFakeApi({
      deleteAccount: vi
        .fn()
        .mockRejectedValueOnce(new ApiError(400, 'Your password is incorrect.'))
        .mockResolvedValueOnce(null),
    });
    const { user } = renderYou(api);
    await user.click(await screen.findByRole('button', { name: 'Delete account' }));
    const confirmButton = screen.getByRole('button', { name: 'Permanently delete my account' });

    await user.click(confirmButton);
    expect(screen.getByText('Enter your password to confirm.')).toBeInTheDocument();
    expect(api.deleteAccount).not.toHaveBeenCalled();

    const field = screen.getByLabelText('Confirm with your password', { selector: 'input' });
    await user.type(field, 'wrong');
    await user.click(confirmButton);
    expect(await screen.findByText('Your password is incorrect.')).toBeInTheDocument();

    await user.clear(field);
    await user.type(field, 'cleanAir2026!');
    await user.click(confirmButton);
    expect(api.deleteAccount).toHaveBeenLastCalledWith('cleanAir2026!');
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'));
  });

  it('can cancel account deletion', async () => {
    const { user } = renderYou();
    await user.click(await screen.findByRole('button', { name: 'Delete account' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Permanently delete my account' })).not.toBeInTheDocument();
  });

  it('has no detectable accessibility violations', async () => {
    renderYou();
    await screen.findByRole('checkbox', { name: /Took the metro/ });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
