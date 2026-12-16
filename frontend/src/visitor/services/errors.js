/** Normalized service error. `kind` drives the recovery UI. */
export class ServiceError extends Error {
  constructor({ kind, status = 0, code = 'UNKNOWN', message = '' }) {
    super(message || code);
    this.name = 'ServiceError';
    this.kind = kind; // network | timeout | unavailable | input | auth | not_found | server | contract | cancelled
    this.status = status;
    this.code = code;
  }
}
export function kindFromStatus(status) {
  if (status === 400 || status === 413 || status === 415 || status === 422) return 'input';
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'not_found';
  // 429: the public demo's request limit — same visitor message ("temporarily unavailable, try again shortly").
  if (status === 429 || status === 502 || status === 503 || status === 504) return 'unavailable';
  return 'server';
}
