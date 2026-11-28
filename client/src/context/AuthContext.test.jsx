import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { anonymousApi, createFakeApi, USER } from '../testUtils.jsx';
import { AirProvider, useAir } from './AirContext.jsx';
import { ApiProvider } from './ApiContext.jsx';
import { AuthProvider, useAuth } from './AuthContext.jsx';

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

describe('AuthProvider', () => {
  it('restores an existing session on load', async () => {
    const api = createFakeApi();
    const { result } = renderHook(() => useAuth(), { wrapper: withProviders(api) });
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.user).toEqual(USER);
  });

  it('becomes anonymous without a session and supports login, signup, update and logout', async () => {
    const api = anonymousApi();
    const { result } = renderHook(() => useAuth(), { wrapper: withProviders(api) });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));

    await act(() => result.current.login({ email: 'meera@example.com', password: 'x' }));
    expect(result.current.status).toBe('authenticated');

    act(() => result.current.updateUser({ ...USER, username: 'renamed' }));
    expect(result.current.user.username).toBe('renamed');

    await act(() => result.current.logout());
    expect(result.current.status).toBe('anonymous');
    expect(api.logout).toHaveBeenCalled();

    await act(() => result.current.signup({ username: 'new_user', email: 'n@example.com', password: 'abc12345' }));
    expect(result.current.user.username).toBe('new_user');

    act(() => result.current.clear());
    expect(result.current.user).toBeNull();
  });

  it('still signs out locally if the logout request fails', async () => {
    const api = createFakeApi({ logout: vi.fn(async () => Promise.reject(new Error('offline'))) });
    const { result } = renderHook(() => useAuth(), { wrapper: withProviders(api) });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    await act(() => result.current.logout().catch(() => {}));
    expect(result.current.status).toBe('anonymous');
  });

  it('signs out when the API reports an expired session', async () => {
    let expire;
    const api = createFakeApi({
      onUnauthorized: vi.fn((listener) => {
        expire = listener;
        return () => {};
      }),
    });
    const { result } = renderHook(() => useAuth(), { wrapper: withProviders(api) });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    act(() => expire());
    expect(result.current.status).toBe('anonymous');
  });

  it('throws a helpful error outside the provider', () => {
    // React reports the thrown error to the page as well; mark it handled so the test log stays clean.
    const handled = (event) => event.preventDefault();
    window.addEventListener('error', handled);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useAuth())).toThrow(/AuthProvider/);
    expect(() => renderHook(() => useAir())).toThrow(/AirProvider/);
    console.error.mockRestore();
    window.removeEventListener('error', handled);
  });
});
