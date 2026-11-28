import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { useAir } from '../context/AirContext.jsx';
import { GAUGE_SEGMENTS } from '../lib/aqi.js';
import { axe } from '../setupTests.js';
import { AIR, createFakeApi, fakeGeolocation, renderWithApp } from '../testUtils.jsx';
import { AqiGauge, AqiHero, HazardBanner, LocationGate } from './Air.jsx';

/** Loads a reading into AirContext, then renders `children` once it is ready. */
function WithAir({ children }) {
  const { choosePlace, air } = useAir();
  useEffect(() => {
    choosePlace({ lat: 28.61, lon: 77.21 });
  }, [choosePlace]);
  return air ? children : null;
}

describe('AqiGauge', () => {
  it('describes the reading for screen readers and places the marker on the 0–500 scale', () => {
    const { container } = render(<AqiGauge aqi={250} label="Poor" />);
    expect(screen.getByRole('img', { name: 'India AQI 250 on a 0 to 500 scale: Poor' })).toBeInTheDocument();
    expect(container.querySelector('.gauge__marker')).toHaveStyle({ left: '50%' });
    expect(container.querySelectorAll('.gauge__segment')).toHaveLength(GAUGE_SEGMENTS.length);
    expect(container.querySelector('.gauge__ticks')).toHaveAttribute('aria-hidden', 'true');
  });

  it('keeps the marker on the scale for extreme readings', () => {
    const { container } = render(<AqiGauge aqi={720} label="Severe" />);
    expect(container.querySelector('.gauge__marker')).toHaveStyle({ left: '100%' });
  });
});

describe('AqiHero', () => {
  it('shows the district, India AQI, band, main pollutant, readings and source', () => {
    const { container } = render(<AqiHero air={AIR} onRefresh={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'South Delhi' })).toBeInTheDocument();
    expect(screen.getByText('Delhi, India')).toBeInTheDocument();
    expect(screen.getByText('India AQI · CPCB')).toBeInTheDocument();
    expect(screen.getByText('Main pollutant: PM2.5')).toBeInTheDocument();
    expect(container.querySelector('.aqi-hero')).toHaveClass('band-poor');
    expect(container.querySelector('.pollutants')).toHaveTextContent('PM2.598.4 µg/m³NO₂41 µg/m³');
    expect(screen.getByText(/Anand Vihar/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Air quality in South Delhi: India AQI 245, Poor. Main pollutant PM2.5.');
  });

  it('refreshes on demand and shows progress', async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();
    const { rerender } = render(<AqiHero air={AIR} onRefresh={onRefresh} />);
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledOnce();
    rerender(<AqiHero air={AIR} onRefresh={onRefresh} refreshing />);
    expect(screen.getByRole('button', { name: 'Refreshing…' })).toBeDisabled();
  });

  it('leaves out optional parts the data does not have', () => {
    const air = { ...AIR, prominent: null, pollutants: [], location: { district: 'Leh' } };
    const { container } = render(<AqiHero air={air} onRefresh={vi.fn()} />);
    expect(screen.queryByText(/Main pollutant/)).not.toBeInTheDocument();
    expect(container.querySelector('.pollutants')).toBeNull();
    expect(container.querySelector('.aqi-hero__region')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Air quality in Leh: India AQI 245, Poor.');
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = render(<AqiHero air={AIR} onRefresh={vi.fn()} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('HazardBanner', () => {
  it('prompts for location when no reading is available', async () => {
    renderWithApp(<HazardBanner />);
    expect(await screen.findByText(/Share your location on Home/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Home' })).toBeInTheDocument();
  });

  it('omits hazards when the air is acceptable', async () => {
    function Good() {
      const { choosePlace, air } = useAir();
      useEffect(() => {
        choosePlace({ lat: 1, lon: 1 });
      }, [choosePlace]);
      return air ? <HazardBanner /> : null;
    }
    const api = createFakeApi({
      getAir: vi.fn(async () => ({ ...AIR, aqi: 42, category: { key: 'good', label: 'Good', hazards: ['x'], isHigh: false } })),
    });
    renderWithApp(<Good />, { api });
    expect(await screen.findByText('AQI 42')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});

describe('HazardBanner with a high reading', () => {
  it('lists the health hazards and the AQI scale', async () => {
    renderWithApp(
      <WithAir>
        <HazardBanner />
      </WithAir>,
    );
    const banner = await screen.findByRole('region', { name: 'Air quality' });
    expect(banner).toHaveClass('hazard--high', 'band-poor');
    expect(banner).toHaveTextContent('AQI 245 · Poor in South Delhi');
    expect(within(banner).getByText('India AQI · CPCB')).toBeInTheDocument();
    expect(within(banner).getAllByRole('listitem')).toHaveLength(AIR.category.hazards.length);
  });

  it('says it is fetching while the reading loads', async () => {
    const api = createFakeApi({ getAir: vi.fn(() => new Promise(() => {})) });
    function Loading() {
      const { choosePlace } = useAir();
      useEffect(() => {
        choosePlace({ lat: 1, lon: 1 });
      }, [choosePlace]);
      return <HazardBanner />;
    }
    renderWithApp(<Loading />, { api });
    expect(await screen.findByText('Getting your local air quality…')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Go to Home' })).not.toBeInTheDocument();
  });

  it('has no detectable accessibility violations', async () => {
    renderWithApp(
      <WithAir>
        <HazardBanner />
      </WithAir>,
    );
    await screen.findByRole('region', { name: 'Air quality' });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});

describe('LocationGate', () => {
  it('reads the air for the device position, rounded to about 1 km', async () => {
    const user = userEvent.setup();
    const api = createFakeApi();
    const geolocation = fakeGeolocation({ latitude: 28.61392, longitude: 77.20902 });
    renderWithApp(<LocationGate />, { api, geolocation });
    await user.click(await screen.findByRole('button', { name: 'Use my location' }));
    expect(geolocation.getCurrentPosition).toHaveBeenCalledOnce();
    await waitFor(() => expect(api.getAir).toHaveBeenCalledWith({ lat: 28.61, lon: 77.21 }));
  });

  it('shows progress while the browser finds the position', async () => {
    const user = userEvent.setup();
    const geolocation = { getCurrentPosition: vi.fn() };
    renderWithApp(<LocationGate />, { geolocation });
    await user.click(await screen.findByRole('button', { name: 'Use my location' }));
    expect(screen.getByRole('button', { name: 'Finding you…' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Finding your location');
  });

  it('explains what to do when location access is denied', async () => {
    const user = userEvent.setup();
    renderWithApp(<LocationGate />, { geolocation: fakeGeolocation({ error: { code: 1 } }) });
    await user.click(await screen.findByRole('button', { name: 'Use my location' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Location access is turned off/);
  });

  it('finds a city by name and reads the air there', async () => {
    const user = userEvent.setup();
    const api = createFakeApi({
      searchPlaces: vi.fn(async () => ({
        places: [{ name: 'Lucknow', region: 'Uttar Pradesh', country: 'India', lat: 26.85, lon: 80.95 }],
      })),
    });
    renderWithApp(<LocationGate />, { api });
    await user.type(await screen.findByLabelText('Or search for your city'), 'Lucknow');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(api.searchPlaces).toHaveBeenCalledWith('Lucknow', expect.any(AbortSignal));

    const results = await screen.findByRole('list', { name: 'Matching places' });
    await user.click(within(results).getByRole('button', { name: /Lucknow\s*Uttar Pradesh, India/ }));
    await waitFor(() => expect(api.getAir).toHaveBeenCalledWith({ lat: 26.85, lon: 80.95 }));
  });

  it('ignores searches shorter than two characters', async () => {
    const user = userEvent.setup();
    const api = createFakeApi();
    renderWithApp(<LocationGate />, { api });
    await user.type(await screen.findByLabelText('Or search for your city'), 'a');
    await user.click(screen.getByRole('button', { name: 'Search' }));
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
    renderWithApp(<LocationGate />, { api });
    const input = await screen.findByLabelText('Or search for your city');
    await user.type(input, 'Zzyzx');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('No places matched “Zzyzx”.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('City search is unavailable.');
  });

  it('has no detectable accessibility violations', async () => {
    renderWithApp(<LocationGate />);
    await screen.findByRole('button', { name: 'Use my location' });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
