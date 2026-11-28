import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { axe } from '../setupTests.js';
import { AIR, createFakeApi, fakeGeolocation, renderWithApp } from '../testUtils.jsx';
import HomePage, { greeting } from './HomePage.jsx';

describe('HomePage', () => {
  it('asks for location on open, then shows the district and live AQI at the top', async () => {
    const geolocation = fakeGeolocation();
    const { api } = renderWithApp(<HomePage />, { geolocation });

    const hero = await screen.findByRole('region', { name: 'South Delhi' });
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(api.getAir).toHaveBeenCalledWith({ lat: 28.61, lon: 77.21 });
    expect(within(hero).getByRole('heading', { level: 1, name: 'South Delhi' })).toBeInTheDocument();
    expect(within(hero).getByText('245')).toBeInTheDocument();
    expect(within(hero).getByText('Poor')).toBeInTheDocument();
    expect(within(hero).getByText('India AQI · CPCB')).toBeInTheDocument();
    expect(within(hero).queryByText(/US AQI/)).not.toBeInTheDocument();
    expect(within(hero).getByText('Main pollutant: PM2.5')).toBeInTheDocument();
    expect(within(hero).getByText(/CPCB station · Anand Vihar/)).toBeInTheDocument();
    expect(within(hero).getByRole('img', { name: 'India AQI 245 on a 0 to 500 scale: Poor' })).toBeInTheDocument();
    expect(within(hero).getByText('PM2.5')).toBeInTheDocument();
  });

  it('shows general AI suggestions with their impact', async () => {
    const { api } = renderWithApp(<HomePage />);
    const list = await screen.findByRole('list', { name: 'General suggestions' });
    expect(api.getSuggestions).toHaveBeenCalledWith({ lat: 28.61, lon: 77.21 }, expect.any(AbortSignal));
    expect(within(list).getByRole('heading', { name: 'Wear a sealed N95' })).toBeInTheDocument();
    expect(within(list).getByText('Filters 95% of PM2.5.')).toBeInTheDocument();
    expect(screen.getByText(/Written by Gemini/)).toBeInTheDocument();
  });

  it('asks whether the user is staying in or going out, and tailors the plan', async () => {
    const user = userEvent.setup();
    const { api } = renderWithApp(<HomePage />);
    expect(await screen.findByRole('heading', { name: /staying in or heading out/ })).toBeInTheDocument();

    const out = screen.getByRole('button', { name: /Heading out/ });
    await user.click(out);
    expect(out).toHaveAttribute('aria-pressed', 'true');
    expect(api.getPlan).toHaveBeenLastCalledWith({ lat: 28.61, lon: 77.21 }, 'outdoor', expect.any(AbortSignal));
    expect(await screen.findByRole('list', { name: 'Plan for heading out' })).toHaveTextContent('Take the quieter street');
    expect(screen.getByText(/Offline guidance/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Staying in/ }));
    expect(await screen.findByRole('list', { name: 'Plan for staying in' })).toHaveTextContent('Build a DIY box-fan filter');
  });

  it('refreshes the reading on demand', async () => {
    const user = userEvent.setup();
    const { api } = renderWithApp(<HomePage />);
    await user.click(await screen.findByRole('button', { name: /Refresh/ }));
    await waitFor(() => expect(api.getAir).toHaveBeenCalledTimes(2));
  });

  it('shows errors from suggestion and plan requests', async () => {
    const user = userEvent.setup();
    const api = createFakeApi({
      getSuggestions: vi.fn(async () => Promise.reject(new ApiError(429, 'You are sending requests very quickly.'))),
      getPlan: vi.fn(async () => Promise.reject(new ApiError(500, 'Plan failed.'))),
    });
    renderWithApp(<HomePage />, { api });
    expect(await screen.findByText('You are sending requests very quickly.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Staying in/ }));
    expect(await screen.findByText('Plan failed.')).toBeInTheDocument();
  });

  it('reports a failed refresh while keeping the last reading', async () => {
    const user = userEvent.setup();
    const api = createFakeApi();
    renderWithApp(<HomePage />, { api });
    await screen.findByRole('region', { name: 'South Delhi' });
    api.getAir.mockRejectedValueOnce(new Error('Upstream down'));
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    expect(await screen.findByText('Could not refresh: Upstream down')).toBeInTheDocument();
    expect(screen.getByText('245')).toBeInTheDocument();
  });

  it('falls back to city search when location is denied', async () => {
    const user = userEvent.setup();
    const api = createFakeApi({
      searchPlaces: vi.fn(async () => ({
        places: [{ name: 'Lahore', region: 'Punjab', country: 'Pakistan', lat: 31.55, lon: 74.34 }],
      })),
      getAir: vi.fn(async () => ({ ...AIR, location: { ...AIR.location, district: 'Lahore' } })),
    });
    renderWithApp(<HomePage />, { api, geolocation: fakeGeolocation({ error: { code: 1 } }) });

    expect(await screen.findByRole('alert')).toHaveTextContent(/turned off/);
    expect(screen.getByRole('heading', { name: 'Where are you breathing today?' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Or search for your city'), 'Lahore');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.click(await screen.findByRole('button', { name: /Lahore/ }));

    expect(api.getAir).toHaveBeenCalledWith({ lat: 31.55, lon: 74.34 });
    expect(await screen.findByRole('heading', { level: 1, name: 'Lahore' })).toBeInTheDocument();
  });

  it('handles empty and failed city searches', async () => {
    const user = userEvent.setup();
    const api = createFakeApi({
      searchPlaces: vi
        .fn()
        .mockResolvedValueOnce({ places: [] })
        .mockRejectedValueOnce(new ApiError(502, 'Search is unavailable.')),
    });
    renderWithApp(<HomePage />, { api, geolocation: fakeGeolocation({ error: { code: 2 } }) });
    const input = await screen.findByLabelText('Or search for your city');

    await user.type(input, 'x');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(api.searchPlaces).not.toHaveBeenCalled(); // too short

    await user.type(input, 'yz');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('No places matched “xyz”.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Search is unavailable.')).toBeInTheDocument();
  });

  it('retries location from the gate', async () => {
    const user = userEvent.setup();
    const geolocation = fakeGeolocation({ error: { code: 3 } });
    renderWithApp(<HomePage />, { geolocation });
    await user.click(await screen.findByRole('button', { name: /Use my location/ }));
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(2);
  });

  it('has no detectable accessibility violations once loaded', async () => {
    renderWithApp(<HomePage />);
    await screen.findByRole('list', { name: 'General suggestions' });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});


describe('greeting', () => {
  it('matches the time of day', () => {
    expect(greeting(new Date(2026, 10, 22, 8))).toBe('Good morning');
    expect(greeting(new Date(2026, 10, 22, 14))).toBe('Good afternoon');
    expect(greeting(new Date(2026, 10, 22, 20))).toBe('Good evening');
  });
});

