import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AIR, createFakeApi, fakeGeolocation } from '../testUtils.jsx';
import { AirProvider, useAir } from './AirContext.jsx';
import { ApiProvider } from './ApiContext.jsx';
import { AuthProvider } from './AuthContext.jsx';

function withProviders(api, geolocation) {
  return function Wrapper({ children }) {
    return (
      <ApiProvider api={api}>
        <AuthProvider>
          <AirProvider geolocation={geolocation}>{children}</AirProvider>
        </AuthProvider>
      </ApiProvider>
    );
  };
}

describe('AirProvider', () => {
  it('locates the user with rounded coordinates and loads the AQI', async () => {
    const api = createFakeApi();
    const geolocation = fakeGeolocation();
    const { result } = renderHook(() => useAir(), { wrapper: withProviders(api, geolocation) });
    expect(result.current.status).toBe('idle');
    await act(() => result.current.locate());
    expect(api.getAir).toHaveBeenCalledWith({ lat: 28.61, lon: 77.21 });
    expect(result.current).toMatchObject({ status: 'ready', air: AIR, error: null });
  });

  it('reports permission denial', async () => {
    const geolocation = fakeGeolocation({ error: { code: 1 } });
    const { result } = renderHook(() => useAir(), { wrapper: withProviders(createFakeApi(), geolocation) });
    await act(() => result.current.locate());
    expect(result.current.status).toBe('denied');
    expect(result.current.error).toMatch(/turned off/);
  });

  it('reports other geolocation errors', async () => {
    const geolocation = fakeGeolocation({ error: { code: 3 } });
    const { result } = renderHook(() => useAir(), { wrapper: withProviders(createFakeApi(), geolocation) });
    await act(() => result.current.locate());
    expect(result.current.status).toBe('error');
  });

  it('handles browsers without geolocation', async () => {
    const { result } = renderHook(() => useAir(), { wrapper: withProviders(createFakeApi(), null) });
    await act(() => result.current.locate());
    expect(result.current.status).toBe('unsupported');
  });

  it('loads a searched place, refreshes it, and surfaces API errors', async () => {
    const api = createFakeApi();
    const { result } = renderHook(() => useAir(), { wrapper: withProviders(api, fakeGeolocation()) });
    act(() => result.current.refresh()); // no-op without coords
    expect(api.getAir).not.toHaveBeenCalled();

    await act(() => result.current.choosePlace({ name: 'Lahore', lat: 31.55, lon: 74.34 }));
    expect(api.getAir).toHaveBeenLastCalledWith({ lat: 31.55, lon: 74.34 });

    api.getAir.mockRejectedValueOnce(new Error('Upstream down'));
    await act(async () => result.current.refresh());
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe('Upstream down');
    expect(result.current.air).toEqual(AIR); // keeps last good reading
  });

  it('ignores a stale response that arrives after a newer request', async () => {
    let resolveFirst;
    const api = createFakeApi({
      getAir: vi
        .fn()
        .mockImplementationOnce(() => new Promise((r) => (resolveFirst = r)))
        .mockResolvedValueOnce({ ...AIR, aqi: 90 }),
    });
    const { result } = renderHook(() => useAir(), { wrapper: withProviders(api, fakeGeolocation()) });
    let first;
    act(() => {
      first = result.current.choosePlace({ lat: 1, lon: 1 });
    });
    await act(() => result.current.choosePlace({ lat: 2, lon: 2 }));
    await act(async () => {
      resolveFirst({ ...AIR, aqi: 400 });
      await first;
    });
    expect(result.current.air.aqi).toBe(90);
  });
});
