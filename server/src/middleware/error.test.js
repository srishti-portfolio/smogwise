import { describe, expect, it, vi } from 'vitest';
import { badRequest, notFound } from '../lib/errors.js';
import { createErrorHandler, notFoundHandler } from './error.js';

function fakeRes() {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
}

const req = { method: 'POST', path: '/api/chats' };

describe('notFoundHandler', () => {
  it('answers unknown API routes with a JSON 404', () => {
    const res = fakeRes();
    notFoundHandler(req, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: { message: 'Route not found.' } });
  });
});

describe('createErrorHandler', () => {
  const logger = { error: vi.fn() };
  const handle = createErrorHandler({ logger });

  it('has the four-argument signature Express needs to treat it as an error handler', () => {
    expect(handle).toHaveLength(4);
  });

  it('returns known HTTP errors with their status and message', () => {
    const res = fakeRes();
    handle(notFound('Chat not found.'), req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: { message: 'Chat not found.' } });
  });

  it('includes field-level validation details when present', () => {
    const res = fakeRes();
    const details = [{ field: 'email', message: 'Enter a valid email address.' }];
    handle(badRequest('Please check the highlighted fields.', details), req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: { message: 'Please check the highlighted fields.', details } });
  });

  it('maps oversized bodies to 413', () => {
    const res = fakeRes();
    handle({ type: 'entity.too.large' }, req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(413);
  });

  it('maps malformed JSON to 400', () => {
    const res = fakeRes();
    handle({ type: 'entity.parse.failed' }, req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: { message: 'Malformed JSON body.' } });
  });

  it('logs unexpected errors and hides their details from the client', () => {
    const res = fakeRes();
    handle(new Error('connection refused: db-host:5432'), req, res, vi.fn());
    expect(logger.error).toHaveBeenCalledWith('unhandled_error', {
      method: 'POST',
      path: '/api/chats',
      message: 'connection refused: db-host:5432',
    });
    expect(res.status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(res.json.mock.calls[0][0])).not.toContain('db-host');
  });

  it('copes with a non-Error value being thrown', () => {
    const res = fakeRes();
    handle(undefined, req, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(500);
  });
});
