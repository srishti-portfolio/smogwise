import { describe, expect, it, vi } from 'vitest';
import { HttpError } from '../lib/errors.js';
import { CSRF_HEADER, CSRF_VALUE, noStore, requireCsrfHeader } from './security.js';

function fakeReq(method, headers = {}) {
  return { method, get: (name) => headers[name.toLowerCase()] };
}

describe('requireCsrfHeader', () => {
  it.each(['GET', 'HEAD', 'OPTIONS'])('lets safe %s requests through without the header', (method) => {
    const next = vi.fn();
    requireCsrfHeader(fakeReq(method), {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('blocks %s requests without the header', (method) => {
    const next = vi.fn();
    requireCsrfHeader(fakeReq(method), {}, next);
    const [error] = next.mock.calls[0];
    expect(error).toBeInstanceOf(HttpError);
    expect(error.status).toBe(403);
  });

  it('blocks a header with the wrong value', () => {
    const next = vi.fn();
    requireCsrfHeader(fakeReq('POST', { [CSRF_HEADER]: 'XMLHttpRequest' }), {}, next);
    expect(next.mock.calls[0][0].status).toBe(403);
  });

  it('allows state-changing requests that carry the header', () => {
    const next = vi.fn();
    requireCsrfHeader(fakeReq('POST', { [CSRF_HEADER]: CSRF_VALUE }), {}, next);
    expect(next).toHaveBeenCalledWith();
  });
});

describe('noStore', () => {
  it('stops browsers and proxies from caching personal API responses', () => {
    const res = { set: vi.fn() };
    const next = vi.fn();
    noStore({}, res, next);
    expect(res.set).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(next).toHaveBeenCalledOnce();
  });
});
