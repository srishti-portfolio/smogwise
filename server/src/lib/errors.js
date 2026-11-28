export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (message, details) => new HttpError(400, message, details);
export const unauthorized = (message = 'Please sign in to continue.') => new HttpError(401, message);
export const forbidden = (message = 'You do not have access to this resource.') =>
  new HttpError(403, message);
export const notFound = (message = 'Not found.') => new HttpError(404, message);
export const conflict = (message) => new HttpError(409, message);
export const badGateway = (message = 'An upstream service is unavailable.') =>
  new HttpError(502, message);

/** Postgres unique-violation → friendly 409 naming the clashing field. */
export function mapUniqueViolation(err) {
  if (err?.code !== '23505') return err;
  const constraint = String(err.constraint ?? '');
  if (constraint.includes('email')) return conflict('That email is already registered.');
  if (constraint.includes('username')) return conflict('That username is already taken.');
  return conflict('That value is already in use.');
}
