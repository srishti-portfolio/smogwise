import { HttpError } from '../lib/errors.js';

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: { message: 'Route not found.' } });
}

/** Central error handler: consistent JSON shape, no stack traces leaked to clients. */
export function createErrorHandler({ logger }) {
  // Express identifies error handlers by arity, so all four params are required.
  return function errorHandler(err, req, res, _next) {
    if (err instanceof HttpError) {
      const body = { message: err.message };
      if (err.details) body.details = err.details;
      return res.status(err.status).json({ error: body });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: { message: 'Request is too large.' } });
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { message: 'Malformed JSON body.' } });
    }

    logger.error('unhandled_error', { method: req.method, path: req.path, message: err?.message });
    return res.status(500).json({ error: { message: 'Something went wrong. Please try again.' } });
  };
}
