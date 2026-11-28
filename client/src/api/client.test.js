import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApi } from './client.js';

function respond(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: body === undefined ? async () => Promise.reject(new Error('no body')) : async () => body,
  };
}

function setup(...responses) {
  const fetchImpl = vi.fn();
  responses.forEach((r) => (r instanceof Error ? fetchImpl.mockRejectedValueOnce(r) : fetchImpl.mockResolvedValueOnce(r)));
  return { api: createApi({ fetchImpl }), fetchImpl };
}

describe('createApi', () => {
  it('sends GET requests without a body or CSRF header', async () => {
    const { api, fetchImpl } = setup(respond(200, { user: { id: 'u1' } }));
    await expect(api.me()).resolves.toEqual({ user: { id: 'u1' } });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/auth/me');
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('same-origin');
    expect(init.body).toBeUndefined();
    expect(init.headers['X-Requested-With']).toBeUndefined();
  });

  it('adds the CSRF header and JSON body to mutations', async () => {
    const { api, fetchImpl } = setup(respond(201, { user: {} }));
    await api.signup({ username: 'a', email: 'b', password: 'c', acceptPrivacy: true });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/auth/signup');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'X-Requested-With': 'Smogwise', 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toMatchObject({ username: 'a', acceptPrivacy: true });
  });

  it('keeps coordinates out of the URL', async () => {
    const { api, fetchImpl } = setup(respond(200, {}));
    await api.getAir({ lat: 28.61, lon: 77.21 });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/air/current');
    expect(url).not.toContain('28.61');
    expect(JSON.parse(init.body)).toEqual({ lat: 28.61, lon: 77.21 });
  });

  it('returns null for 204 responses', async () => {
    const { api } = setup(respond(204));
    await expect(api.logout()).resolves.toBeNull();
  });

  it('throws ApiError with server message and field details', async () => {
    const { api } = setup(respond(409, { error: { message: 'Taken', details: [{ field: 'email', message: 'Taken' }] } }));
    const error = await api.signup({}).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, message: 'Taken', details: [{ field: 'email', message: 'Taken' }] });
  });

  it('falls back to a generic message when the error body is not JSON', async () => {
    const { api } = setup(respond(500));
    await expect(api.listChats()).rejects.toMatchObject({ status: 500, message: 'Request failed (500).', details: [] });
  });

  it('converts network failures into a friendly ApiError', async () => {
    const { api } = setup(new TypeError('Failed to fetch'));
    await expect(api.listChats()).rejects.toMatchObject({ status: 0, message: expect.stringMatching(/Network error/) });
  });

  it('rethrows aborts untouched', async () => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    const { api } = setup(abort);
    await expect(api.listChats()).rejects.toBe(abort);
  });

  it('notifies listeners when a protected call returns 401, but not for auth calls', async () => {
    const { api } = setup(respond(401, { error: { message: 'Expired' } }), respond(401, { error: { message: 'Bad login' } }));
    const listener = vi.fn();
    const unsubscribe = api.onUnauthorized(listener);
    await api.listChats().catch(() => {});
    await api.login({}).catch(() => {});
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('builds every endpoint correctly', async () => {
    const fetchImpl = vi.fn(async () => respond(200, {}));
    const api = createApi({ fetchImpl, baseUrl: '/v1' });
    const signal = new AbortController().signal;
    await api.login({ email: 'e', password: 'p' });
    await api.searchPlaces('Delhi', signal);
    await api.getSuggestions({ lat: 1, lon: 2 });
    await api.getPlan({ lat: 1, lon: 2 }, 'outdoor');
    await api.getActions(null);
    await api.createChat();
    await api.createChat('Titled');
    await api.getChat('a/b');
    await api.renameChat('c1', 'New');
    await api.deleteChat('c1');
    await api.sendMessage('c1', { content: 'hi' });
    await api.listContributions({ from: '2026-11-01', to: '2026-11-30' });
    await api.saveContributions('2026-11-22', []);
    await api.updateProfile({ username: 'x' });
    await api.changePassword({ currentPassword: 'a', newPassword: 'b' });
    await api.deleteAccount('pw');

    const calls = fetchImpl.mock.calls.map(([url, init]) => `${init.method} ${url} ${init.body ?? ''}`);
    expect(calls).toEqual([
      'POST /v1/auth/login {"email":"e","password":"p"}',
      'POST /v1/air/places {"query":"Delhi"}',
      'POST /v1/assist/suggestions {"lat":1,"lon":2}',
      'POST /v1/assist/plan {"lat":1,"lon":2,"mode":"outdoor"}',
      'POST /v1/assist/actions {}',
      'POST /v1/chats {}',
      'POST /v1/chats {"title":"Titled"}',
      'GET /v1/chats/a%2Fb ',
      'PATCH /v1/chats/c1 {"title":"New"}',
      'DELETE /v1/chats/c1 ',
      'POST /v1/chats/c1/messages {"content":"hi"}',
      'GET /v1/contributions?from=2026-11-01&to=2026-11-30 ',
      'PUT /v1/contributions/2026-11-22 {"items":[]}',
      'PATCH /v1/me {"username":"x"}',
      'PUT /v1/me/password {"currentPassword":"a","newPassword":"b"}',
      'DELETE /v1/me {"password":"pw"}',
    ]);
    expect(fetchImpl.mock.calls[1][1].signal).toBe(signal);
  });

  it('uses the global fetch by default', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => respond(200, { ok: true }));
    try {
      await expect(createApi().request('/health')).resolves.toEqual({ ok: true });
    } finally {
      globalThis.fetch = original;
    }
  });
});
