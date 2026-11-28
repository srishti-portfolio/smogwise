import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import { ApiError } from './api/client.js';
import { ProtectedRoute } from './components/RouteGuards.jsx';
import { AirProvider } from './context/AirContext.jsx';
import { ApiProvider } from './context/ApiContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';

export const USER = {
  id: 'u1',
  username: 'meera_k',
  email: 'meera@example.com',
  avatar: null,
  lifestyle: {},
  createdAt: '2026-01-15T00:00:00Z',
};

export const AIR = {
  location: { district: 'South Delhi', region: 'Delhi', country: 'India', lat: 28.61, lon: 77.21 },
  aqi: 245,
  scale: 'India National AQI (CPCB)',
  category: {
    key: 'poor',
    label: 'Poor',
    hazards: ['Most people may feel breathing discomfort on prolonged exposure.', 'People with heart disease are at greater risk.'],
    isHigh: true,
  },
  prominent: 'PM2.5',
  pollutants: [
    { key: 'pm25', label: 'PM2.5', value: 98.4, unit: 'µg/m³' },
    { key: 'no2', label: 'NO₂', value: 41, unit: 'µg/m³' },
  ],
  observedAt: new Date().toISOString(),
  source: 'CPCB station · Anand Vihar, Delhi - DPCC (3.2 km away)',
};

export const SUGGESTIONS = [
  { title: 'Wear a sealed N95', detail: 'Check the seal.', impact: 'Filters 95% of PM2.5.' },
  { title: 'Skip one car trip', detail: 'Take the metro.', impact: 'Avoids 2 kg CO₂.' },
];

export const ACTIONS = [
  { label: 'Took the metro instead of driving', impact: 'About 2 kg CO₂ avoided.' },
  { label: 'Composted leaves', impact: 'Less smoke on your street.' },
];

export function createFakeApi(overrides = {}) {
  return {
    onUnauthorized: vi.fn(() => () => {}),
    signup: vi.fn(async (payload) => ({ user: { ...USER, username: payload.username, email: payload.email } })),
    login: vi.fn(async () => ({ user: USER })),
    logout: vi.fn(async () => null),
    me: vi.fn(async () => ({ user: USER })),
    getAir: vi.fn(async () => AIR),
    searchPlaces: vi.fn(async () => ({ places: [] })),
    getSuggestions: vi.fn(async () => ({ suggestions: SUGGESTIONS, source: 'gemini' })),
    getPlan: vi.fn(async (_coords, mode) => ({
      mode,
      source: 'fallback',
      suggestions:
        mode === 'outdoor'
          ? [{ title: 'Take the quieter street', detail: 'One road back.', impact: 'Lower exposure.' }]
          : [{ title: 'Build a DIY box-fan filter', detail: 'MERV-13 on a fan.', impact: 'Halves room PM2.5.' }],
    })),
    getActions: vi.fn(async () => ({ actions: ACTIONS, source: 'fallback' })),
    listChats: vi.fn(async () => ({ chats: [] })),
    createChat: vi.fn(async () => ({
      chat: { id: 'c-new', title: 'New conversation', createdAt: '2026-11-22T08:00:00Z', updatedAt: '2026-11-22T08:00:00Z' },
    })),
    getChat: vi.fn(async (id) => ({
      chat: { id, title: 'New conversation', createdAt: '2026-11-22T08:00:00Z', updatedAt: '2026-11-22T08:00:00Z' },
      messages: [],
    })),
    renameChat: vi.fn(),
    deleteChat: vi.fn(async () => null),
    sendMessage: vi.fn(async (id, { content }) => ({
      chat: { id, title: content.slice(0, 48), createdAt: '2026-11-22T08:00:00Z', updatedAt: '2026-11-22T08:01:00Z' },
      messages: [
        { id: 'm1', role: 'user', content, createdAt: '2026-11-22T08:01:00Z' },
        { id: 'm2', role: 'model', content: 'Stay in today.\n- **Seal windows** with tape', createdAt: '2026-11-22T08:01:01Z' },
      ],
      source: 'gemini',
    })),
    listContributions: vi.fn(async () => ({ contributions: [] })),
    saveContributions: vi.fn(async (day, items) => ({
      day,
      contributions: items.map((item, i) => ({ id: `k${i}`, day, impact: null, ...item })),
    })),
    updateProfile: vi.fn(async (fields) => ({ user: { ...USER, ...fields } })),
    changePassword: vi.fn(async () => ({ user: USER })),
    deleteAccount: vi.fn(async () => null),
    ...overrides,
  };
}

export const anonymousApi = (overrides = {}) =>
  createFakeApi({ me: vi.fn(async () => Promise.reject(new ApiError(401, 'Please sign in.'))), ...overrides });

export function fakeGeolocation({ latitude = 28.61392, longitude = 77.20902, error } = {}) {
  return {
    getCurrentPosition: vi.fn((onSuccess, onError) => {
      if (error) onError(error);
      else onSuccess({ coords: { latitude, longitude } });
    }),
  };
}

export function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location" hidden>
      {location.pathname}
    </div>
  );
}

/**
 * Renders `ui` at `route` inside every provider the app uses. Protected
 * routes are wrapped in the real ProtectedRoute so auth gating is exercised.
 */
export function renderWithApp(
  ui,
  { api = createFakeApi(), route = '/', path = '/', geolocation = fakeGeolocation(), extraRoutes = null, protect = true } = {},
) {
  const page = <AirProvider geolocation={geolocation}>{ui}</AirProvider>;
  const utils = render(
    <ApiProvider api={api}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <Routes>
            {protect ? (
              <Route element={<ProtectedRoute />}>
                <Route path={path} element={page} />
              </Route>
            ) : (
              <Route path={path} element={page} />
            )}
            <Route path="/login" element={<h1>Sign in screen</h1>} />
            {extraRoutes}
          </Routes>
          <LocationProbe />
        </AuthProvider>
      </MemoryRouter>
    </ApiProvider>,
  );
  return { ...utils, api };
}
