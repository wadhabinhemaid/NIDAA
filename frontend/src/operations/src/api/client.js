// Staff API client for the two M04 endpoints:  GET /api/v1/reports, PATCH /api/v1/reports/{id}/status.
// Holds no provider keys. The staff token is sent only as a Bearer header and is never logged.
import { stripSecrets } from '../lib/reports.js';
import { validateEnvelope, validateReport, describeErrors } from './validate.js';

export const API_PREFIX = '/api/v1';
const TIMEOUT_MS = 10000;

/** kind: unauthorized | forbidden | unavailable | network | not_found | invalid_input | contract | server */
export class ApiError extends Error {
  constructor(kind, { status = null, code = null, message = '' } = {}) {
    super(message || kind);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.code = code;
  }
}

function kindForStatus(status) {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 400 || status === 422) return 'invalid_input';
  if (status === 503) return 'unavailable';
  return 'server';
}

export async function request(path, { token, method = 'GET', body, fetchImpl = globalThis.fetch } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetchImpl(`${API_PREFIX}${path}`, {
      method,
      signal: ctrl.signal,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('network', { message: 'Network request failed or timed out' });
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    /* non-JSON body: handled below */
  }

  if (!res.ok) {
    const err = payload && payload.error ? payload.error : {};
    throw new ApiError(kindForStatus(res.status), { status: res.status, code: err.code ?? null, message: err.message ?? '' });
  }
  if (!payload || !validateEnvelope(payload) || payload.ok !== true) {
    throw new ApiError('contract', { status: res.status, message: `Response envelope invalid: ${describeErrors(validateEnvelope)}` });
  }
  return stripSecrets(payload.data);
}

/**
 * GET /reports (staff only). Contract assumption: data is an array of reports.
 * Each report is validated on its own so one malformed record does not hide the rest.
 */
export async function getReports(token, opts) {
  const data = await request('/reports', { token, ...opts });
  if (!Array.isArray(data)) throw new ApiError('contract', { message: 'GET /reports data is not an array' });
  const reports = [];
  let invalid = 0;
  for (const r of data) {
    if (validateReport(r)) reports.push(r);
    else invalid += 1;
  }
  return { reports, invalid };
}

/** PATCH /reports/{id}/status (staff only). Body: {"status": ...}. Returns the updated report. */
export async function patchReportStatus(token, id, status, opts) {
  const data = await request(`/reports/${encodeURIComponent(id)}/status`, { token, method: 'PATCH', body: { status }, ...opts });
  if (!validateReport(data)) throw new ApiError('contract', { message: `PATCH response invalid: ${describeErrors(validateReport)}` });
  return data;
}
