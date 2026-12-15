import { ENDPOINTS, FIELDS, TIMEOUTS, TRACKING_TOKEN_KEY, authHeader, CONFIRMED_LOCATION_FIELDS } from './contract.js';
import { ServiceError, kindFromStatus } from './errors.js';

const BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');

async function request(path, { method = 'GET', form, headers = {}, timeout = 20000, signal } = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ServiceError({ kind: 'network', code: 'OFFLINE' });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort('timeout'), timeout);
  signal?.addEventListener('abort', () => ctrl.abort('cancel'));
  let res;
  try {
    res = await fetch(BASE + path, { method, body: form, headers: { Accept: 'application/json', ...headers }, signal: ctrl.signal });
  } catch (e) {
    clearTimeout(timer);
    if (ctrl.signal.reason === 'cancel') throw new ServiceError({ kind: 'cancelled', code: 'CANCELLED' });
    if (ctrl.signal.aborted) throw new ServiceError({ kind: 'timeout', code: 'TIMEOUT' });
    throw new ServiceError({ kind: 'network', code: 'NETWORK', message: e.message });
  }
  clearTimeout(timer);
  let body = null;
  try { body = await res.json(); } catch { /* non-JSON (proxy page) */ }
  if (body && typeof body === 'object' && 'ok' in body) {
    if (body.ok && res.ok) return body.data;
    throw new ServiceError({ kind: kindFromStatus(res.status || 500), status: res.status, code: body.error?.code || `HTTP_${res.status}`, message: body.error?.message || '' });
  }
  if (!res.ok) throw new ServiceError({ kind: kindFromStatus(res.status), status: res.status, code: `HTTP_${res.status}` });
  throw new ServiceError({ kind: 'contract', status: res.status, code: 'BAD_ENVELOPE' });
}

const form = (entries) => {
  const f = new FormData();
  for (const [k, v, name] of entries) {
    if (v === undefined || v === null || v === '') continue;
    if (v instanceof Blob) f.append(k, v, name || (v.type === 'audio/wav' ? 'request.wav' : v.type === 'image/png' ? 'photo.png' : 'photo.jpg'));
    else f.append(k, String(v));
  }
  return f;
};
const gpsFields = (gps) => (gps ? [[FIELDS.lat, gps.lat], [FIELDS.lng, gps.lng]] : []);

/** Real backend. Same interface as mockService. */
export const httpService = {
  mode: 'api',
  health: () => request(ENDPOINTS.health, { timeout: TIMEOUTS.health }),

  /** text XOR audio (audio must be a PCM WAV Blob — see lib/wav.js). */
  analyzeAssistance: ({ text, audio, language, signal }) => request(ENDPOINTS.analyzeAssistance, {
    method: 'POST', timeout: TIMEOUTS.analyze, signal,
    form: form([[FIELDS.language, language], [FIELDS.text, text], [FIELDS.audio, text ? null : audio]]),
  }),

  analyzeLocation: ({ image, gps, signal }) => request(ENDPOINTS.analyzeLocation, {
    method: 'POST', timeout: TIMEOUTS.location, signal,
    form: form([[FIELDS.image, image], ...gpsFields(gps)]),
  }),

  /** The backend re-runs both analyses from these same fields and returns Created (+ tracking_token). */
  createReport: async ({ text, audio, language, image, gps, confirmedLocation, signal }) => {
    const extra = CONFIRMED_LOCATION_FIELDS && confirmedLocation
      ? Object.entries(CONFIRMED_LOCATION_FIELDS).map(([k, field]) => [field, confirmedLocation[k]]) : [];
    const data = await request(ENDPOINTS.createReport, {
      method: 'POST', timeout: TIMEOUTS.report, signal,
      form: form([[FIELDS.language, language], [FIELDS.text, text], [FIELDS.audio, text ? null : audio], [FIELDS.image, image], ...gpsFields(gps), ...extra]),
    });
    if (!data?.id) throw new ServiceError({ kind: 'contract', code: 'BAD_REPORT' });
    return { ...data, tracking_token: data[TRACKING_TOKEN_KEY] };
  },

  getReport: async ({ id, token, signal }) => {
    const data = await request(ENDPOINTS.getReport(id), { timeout: TIMEOUTS.get, signal, headers: authHeader(token) });
    if (!data?.id) throw new ServiceError({ kind: 'contract', code: 'BAD_REPORT' });
    return data;
  },
};
