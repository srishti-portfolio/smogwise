import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { describeGeoError, GEO_DENIED, getPosition } from '../lib/geo.js';
import { useApi } from './ApiContext.jsx';

const AirContext = createContext(null);

/**
 * Shares the user's (rounded) location and live AQI across Home and Assistant,
 * so switching tabs never re-prompts or refetches. Kept in memory only.
 */
export function AirProvider({ children, geolocation = globalThis.navigator?.geolocation }) {
  const api = useApi();
  const [state, setState] = useState({ status: 'idle', coords: null, air: null, error: null });
  const requestId = useRef(0);

  const load = useCallback(
    async (coords) => {
      const id = ++requestId.current;
      setState((s) => ({ ...s, status: 'loading', coords, error: null }));
      try {
        const air = await api.getAir(coords);
        if (id === requestId.current) setState({ status: 'ready', coords, air, error: null });
      } catch (err) {
        if (id === requestId.current) setState((s) => ({ ...s, status: 'error', error: err.message }));
      }
    },
    [api],
  );

  const locate = useCallback(async () => {
    if (!geolocation) {
      setState((s) => ({
        ...s,
        status: 'unsupported',
        error: 'This browser cannot share your location. Search for your city instead.',
      }));
      return;
    }
    setState((s) => ({ ...s, status: 'locating', error: null }));
    try {
      await load(await getPosition(geolocation));
    } catch (err) {
      setState((s) => ({
        ...s,
        status: err?.code === GEO_DENIED ? 'denied' : 'error',
        error: describeGeoError(err),
      }));
    }
  }, [geolocation, load]);

  const choosePlace = useCallback((place) => load({ lat: place.lat, lon: place.lon }), [load]);

  const refresh = useCallback(() => {
    if (state.coords) load(state.coords);
  }, [load, state.coords]);

  const value = useMemo(
    () => ({ ...state, locate, choosePlace, refresh }),
    [state, locate, choosePlace, refresh],
  );
  return <AirContext.Provider value={value}>{children}</AirContext.Provider>;
}

export function useAir() {
  const context = useContext(AirContext);
  if (!context) throw new Error('useAir must be used inside <AirProvider>');
  return context;
}
