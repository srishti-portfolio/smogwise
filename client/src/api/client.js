export class ApiError extends Error {
  constructor(status, message, details = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

const json = (body) => ({ body });

/**
 * Thin fetch wrapper for the Smogwise API.
 * - Same-origin only (`/api`), so the HttpOnly SameSite=Strict cookie is sent automatically.
 * - Adds the CSRF header to every state-changing request.
 * - Normalises errors into ApiError with field details for inline form messages.
 */
export function createApi({ baseUrl = '/api', fetchImpl = (...args) => globalThis.fetch(...args) } = {}) {
  const unauthorizedListeners = new Set();

  async function request(path, { method = 'GET', body, signal } = {}) {
    const headers = { Accept: 'application/json' };
    if (method !== 'GET') headers['X-Requested-With'] = 'Smogwise';
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: 'same-origin',
        signal,
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      throw new ApiError(0, 'Network error. Check your connection and try again.');
    }

    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const message = data?.error?.message ?? `Request failed (${response.status}).`;
      if (response.status === 401 && !path.startsWith('/auth/')) {
        unauthorizedListeners.forEach((listener) => listener());
      }
      throw new ApiError(response.status, message, data?.error?.details ?? []);
    }
    return data;
  }

  const post = (path, body, signal) => request(path, { method: 'POST', ...json(body), signal });

  return {
    request,
    /** Subscribe to "session expired" events; returns an unsubscribe function. */
    onUnauthorized(listener) {
      unauthorizedListeners.add(listener);
      return () => unauthorizedListeners.delete(listener);
    },

    // auth
    signup: (payload) => post('/auth/signup', payload),
    login: (payload) => post('/auth/login', payload),
    logout: () => request('/auth/logout', { method: 'POST' }),
    me: (signal) => request('/auth/me', { signal }),

    // air quality (coordinates in the body, never in the URL)
    getAir: ({ lat, lon }, signal) => post('/air/current', { lat, lon }, signal),
    searchPlaces: (query, signal) => post('/air/places', { query }, signal),

    // AI guidance
    getSuggestions: (coords, signal) => post('/assist/suggestions', coords, signal),
    getPlan: (coords, mode, signal) => post('/assist/plan', { ...coords, mode }, signal),
    getActions: (coords, signal) => post('/assist/actions', coords ?? {}, signal),

    // chats
    listChats: (signal) => request('/chats', { signal }),
    createChat: (title) => post('/chats', title ? { title } : {}),
    getChat: (id, signal) => request(`/chats/${encodeURIComponent(id)}`, { signal }),
    renameChat: (id, title) => request(`/chats/${encodeURIComponent(id)}`, { method: 'PATCH', body: { title } }),
    deleteChat: (id) => request(`/chats/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    sendMessage: (id, payload) => post(`/chats/${encodeURIComponent(id)}/messages`, payload),

    // clean-air log
    listContributions: ({ from, to }, signal) =>
      request(`/contributions?${new URLSearchParams({ from, to })}`, { signal }),
    saveContributions: (day, items) =>
      request(`/contributions/${encodeURIComponent(day)}`, { method: 'PUT', body: { items } }),

    // profile
    updateProfile: (fields) => request('/me', { method: 'PATCH', body: fields }),
    changePassword: (payload) => request('/me/password', { method: 'PUT', body: payload }),
    deleteAccount: (password) => request('/me', { method: 'DELETE', body: { password } }),
  };
}

export const api = createApi();
