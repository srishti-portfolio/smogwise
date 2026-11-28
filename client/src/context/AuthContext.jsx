import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useApi } from './ApiContext.jsx';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const api = useApi();
  const [state, setState] = useState({ status: 'loading', user: null });

  useEffect(() => {
    const controller = new AbortController();
    api
      .me(controller.signal)
      .then(({ user }) => setState({ status: 'authenticated', user }))
      .catch((err) => {
        if (err?.name !== 'AbortError') setState({ status: 'anonymous', user: null });
      });
    return () => controller.abort();
  }, [api]);

  // Any 401 from a protected endpoint means the session expired or was revoked.
  useEffect(() => api.onUnauthorized(() => setState({ status: 'anonymous', user: null })), [api]);

  const signIn = useCallback((user) => setState({ status: 'authenticated', user }), []);

  const login = useCallback(
    async (credentials) => {
      const { user } = await api.login(credentials);
      signIn(user);
      return user;
    },
    [api, signIn],
  );

  const signup = useCallback(
    async (details) => {
      const { user } = await api.signup(details);
      signIn(user);
      return user;
    },
    [api, signIn],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setState({ status: 'anonymous', user: null });
    }
  }, [api]);

  const clear = useCallback(() => setState({ status: 'anonymous', user: null }), []);
  const updateUser = useCallback((user) => setState((s) => ({ ...s, user })), []);

  const value = useMemo(
    () => ({ ...state, login, signup, logout, clear, updateUser }),
    [state, login, signup, logout, clear, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
