import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';
import { ApiError } from '../api/client.js';
import { useAir } from '../context/AirContext.jsx';
import { ApiProvider } from '../context/ApiContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { axe } from '../setupTests.js';
import { AIR, createFakeApi, fakeGeolocation, renderWithApp } from '../testUtils.jsx';
import { LocationEditor } from './LocationEditor.jsx';

const LUCKNOW = { name: 'Lucknow', region: 'Uttar Pradesh', country: 'India', lat: 26.85, lon: 80.95 };
const LUCKNOW_AIR = {
  ...AIR,
  aqi: 180,
  location: { district: 'Lucknow', region: 'Uttar Pradesh', country: 'India', lat: 26.85, lon: 80.95 },
};

/** Air readings that follow the chosen coordinates, like the real API. */
const airFor = async ({ lat }) => (lat === LUCKNOW.lat ? LUCKNOW_AIR : AIR);

function apiWithLucknow(overrides = {}) {
  return createFakeApi({
    getAir: vi.fn(airFor),
    searchPlaces: vi.fn(async () => ({ places: [LUCKNOW] })),
    ...overrides,
  });
}

/** Starts the page with the Delhi reading already loaded, as after a visit to Home. */
function WithDelhi({ children }) {
  const { choosePlace, air } = useAir();
  useEffect(() => {
    choosePlace({ lat: 28.61, lon: 77.21 });
  }, [choosePlace]);
  return air ? children : null;
}

async function searchFor(user, text) {
  await user.type(await screen.findByLabelText('Search for a city'), text);
  await user.click(screen.getByRole('button', { name: 'Search' }));
}

describe('LocationEditor', () => {
  it('says when no location has been chosen yet', async () => {
    renderWithApp(<LocationEditor />);
    expect(await screen.findByText(/No location chosen yet/)).toBeInTheDocument();
  });

  it('shows the place the air is currently read for', async () => {
    renderWithApp(
      <WithDelhi>
        <LocationEditor />
      </WithDelhi>,
    );
    expect(await screen.findByText(/Showing air quality for/)).toHaveTextContent(
      'Showing air quality for South Delhi, Delhi, India.',
    );
  });

  it('changes the location to a searched city and confirms it', async () => {
    const user = userEvent.setup();
    const api = apiWithLucknow();
    renderWithApp(
      <WithDelhi>
        <LocationEditor />
      </WithDelhi>,
      { api },
    );
    await screen.findByText(/South Delhi/);

    await searchFor(user, 'Lucknow');
    expect(api.searchPlaces).toHaveBeenCalledWith('Lucknow', expect.any(AbortSignal));
    const results = await screen.findByRole('list', { name: 'Matching places' });
    await user.click(within(results).getByRole('button', { name: /Lucknow\s*Uttar Pradesh, India/ }));

    await waitFor(() => expect(api.getAir).toHaveBeenLastCalledWith({ lat: 26.85, lon: 80.95 }));
    const confirmation = await screen.findByText(/Location updated/);
    expect(confirmation).toHaveTextContent('Location updated. Home now shows the air in Lucknow.');
    expect(within(confirmation).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(screen.getByText(/Showing air quality for/)).toHaveTextContent('Lucknow, Uttar Pradesh, India.');
    expect(screen.queryByRole('list', { name: 'Matching places' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Search for a city')).toHaveValue('');
  });

  it('switches to the device location on request', async () => {
    const user = userEvent.setup();
    const api = createFakeApi();
    const geolocation = fakeGeolocation({ latitude: 28.61392, longitude: 77.20902 });
    renderWithApp(<LocationEditor />, { api, geolocation });
    await user.click(await screen.findByRole('button', { name: 'Use my current location' }));
    expect(geolocation.getCurrentPosition).toHaveBeenCalledOnce();
    await waitFor(() => expect(api.getAir).toHaveBeenCalledWith({ lat: 28.61, lon: 77.21 }));
    expect(await screen.findByText(/Location updated/)).toHaveTextContent('the air in South Delhi');
  });

  it('shows progress while the device location is found', async () => {
    const user = userEvent.setup();
    renderWithApp(<LocationEditor />, { geolocation: { getCurrentPosition: vi.fn() } });
    await user.click(await screen.findByRole('button', { name: 'Use my current location' }));
    expect(screen.getByRole('button', { name: 'Finding you…' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Finding your location');
    expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled();
  });

  it('says it is loading while the new reading is fetched', async () => {
    const user = userEvent.setup();
    const api = apiWithLucknow({ getAir: vi.fn(() => new Promise(() => {})) });
    renderWithApp(<LocationEditor />, { api });
    await searchFor(user, 'Lucknow');
    await user.click(await screen.findByRole('button', { name: /Lucknow/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Loading air quality');
    expect(screen.queryByText(/Location updated/)).not.toBeInTheDocument();
  });

  it('explains when location access is denied', async () => {
    const user = userEvent.setup();
    renderWithApp(<LocationEditor />, { geolocation: fakeGeolocation({ error: { code: 1 } }) });
    await user.click(await screen.findByRole('button', { name: 'Use my current location' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Location access is turned off/);
    expect(screen.queryByText(/Location updated/)).not.toBeInTheDocument();
  });

  it('ignores searches shorter than two characters', async () => {
    const user = userEvent.setup();
    const api = createFakeApi();
    renderWithApp(<LocationEditor />, { api });
    await searchFor(user, 'a');
    expect(api.searchPlaces).not.toHaveBeenCalled();
  });

  it('says when no places match, and shows search errors', async () => {
    const user = userEvent.setup();
    const api = createFakeApi({
      searchPlaces: vi
        .fn()
        .mockResolvedValueOnce({ places: [] })
        .mockRejectedValueOnce(new ApiError(502, 'City search is unavailable.')),
    });
    renderWithApp(<LocationEditor />, { api });
    await searchFor(user, 'Zzyzx');
    expect(await screen.findByText('No places matched “Zzyzx”.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('City search is unavailable.');
  });

  it('has no detectable accessibility violations', async () => {
    const user = userEvent.setup();
    const { container } = renderWithApp(<LocationEditor />, { api: apiWithLucknow() });
    await searchFor(user, 'Lucknow');
    await screen.findByRole('list', { name: 'Matching places' });
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('Changing location from the You tab', () => {
  it('makes Home show the air for the new place', async () => {
    const user = userEvent.setup();
    const api = apiWithLucknow();
    render(
      <ApiProvider api={api}>
        <MemoryRouter initialEntries={['/you']}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </MemoryRouter>
      </ApiProvider>,
    );

    await screen.findByRole('heading', { name: 'Your location' }, { timeout: 5000 });
    await searchFor(user, 'Lucknow');
    await user.click(await screen.findByRole('button', { name: /Lucknow\s*Uttar Pradesh, India/ }));
    await screen.findByText(/Location updated/);

    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Home' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Lucknow' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/Air quality in Lucknow: India AQI 180/)).toBeInTheDocument();
  });
});
