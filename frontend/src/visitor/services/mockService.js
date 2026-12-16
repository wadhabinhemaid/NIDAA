/**
 * DEMONSTRATION SERVICE — no AI, no backend, no network.
 * Returns objects that match the team's contract schemas so screens behave exactly as they
 * will with M02's API. Every screen shows a "Demo" label while this service is active.
 * Replace by setting VITE_DATA_MODE=api (see services/index.js).
 */
import { ServiceError } from './errors.js';
import { getDemo } from '../demo/settings.js';
import { LANDMARKS, landmarkById } from '../demo/landmarks.js';
import { photoById } from '../demo/photos.js';
import { DEMO_RULES, DEMO_ARABIC, DEMO_REPLIES, DEMO_TRANSCRIPTS } from '../demo/content.js';

const wait = (ms, signal) => new Promise((res, rej) => {
  const t = setTimeout(res, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); rej(new ServiceError({ kind: 'cancelled', code: 'CANCELLED' })); });
});
async function gate(ms, signal) {
  const s = getDemo().scenario;
  await wait(s === 'slow' ? ms * 3 : ms, signal);
  if (s === 'network') throw new ServiceError({ kind: 'network', code: 'NETWORK' });
  if (s === 'unavailable') throw new ServiceError({ kind: 'unavailable', status: 503, code: 'SERVICE_UNAVAILABLE', message: 'Demo: provider unavailable' });
}

function classify(text, language) {
  const r = DEMO_RULES.find((x) => x.re.test(text)) || { cat: 'other', pri: 'normal', route: 'manual_review' };
  return {
    original_text: text, language,
    arabic_text: language === 'ar' ? text : DEMO_ARABIC[r.cat],
    category: r.cat, priority: r.pri, route: r.route,
    reply: DEMO_REPLIES[r.cat][language] || DEMO_REPLIES[r.cat].en,
    needs_review: r.cat === 'other',
  };
}
const dist = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180));
const unknown = (gps) => (gps
  ? { status: 'unknown', landmark_id: null, landmark_name: null, lat: gps.lat, lng: gps.lng, similarity: null, source: 'gps', candidates: [] }
  : { status: 'unknown', landmark_id: null, landmark_name: null, lat: null, lng: null, similarity: null, source: 'none', candidates: [] });

const SKEY = 'nidaa.demo.reports';
const store = new Map((() => { try { return JSON.parse(sessionStorage.getItem(SKEY) || '[]'); } catch { return []; } })());
const persist = () => { try { sessionStorage.setItem(SKEY, JSON.stringify([...store])); } catch { /* ignore */ } };
const token = () => { const b = crypto.getRandomValues(new Uint8Array(9)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));

export const mockService = {
  mode: 'demo',
  async health() { await wait(120); return { database: 'demo', language: 'demo', vision: 'demo', staff_configured: false }; },

  async analyzeAssistance({ text, audio, language, signal }) {
    await gate(1700, signal);
    const t = text || (audio ? DEMO_TRANSCRIPTS[language] : '');
    if (!t) throw new ServiceError({ kind: 'input', status: 422, code: 'INVALID_INPUT', message: 'Send either text or audio' });
    return classify(t, language);
  },

  /** demoPhotoId is a demo-only hint (which bundled scene was used); the real API ignores it. */
  async analyzeLocation({ image, gps, demoPhotoId, signal }) {
    await gate(2600, signal);
    if (!image && !gps) throw new ServiceError({ kind: 'input', status: 422, code: 'INVALID_INPUT', message: 'Image or coordinates required' });
    const photo = photoById(demoPhotoId);
    if (getDemo().scenario === 'unknown' || !photo) return unknown(gps); // demo cannot analyse your own photos
    const lm = landmarkById(photo.landmarkId);
    const near = LANDMARKS.filter((l) => l.id !== lm.id).sort((a, b) => dist(a, lm) - dist(b, lm)).slice(0, 2);
    return {
      status: 'matched', landmark_id: lm.id, landmark_name: lm.name_en, lat: lm.lat, lng: lm.lng,
      similarity: 0.83, source: gps ? 'fused' : 'visual',
      candidates: [lm, ...near].map((l, i) => ({ landmark_id: l.id, landmark_name: l.name_en, name_ar: l.name_ar, lat: l.lat, lng: l.lng, similarity: +(0.83 - i * 0.07).toFixed(2) })),
    };
  },

  async createReport({ text, audio, language, image, gps, demoPhotoId, signal }) {
    await gate(2200, signal);
    const assistance = classify(text || DEMO_TRANSCRIPTS[language], language);
    const location = image ? await this.analyzeLocation({ image, gps, demoPhotoId }) : unknown(gps);
    const report = { status: 'new', id: uuid(), created_at: new Date().toISOString(), assistance, location };
    const tok = token();
    store.set(report.id, { report, token: tok, history: [{ status: 'new', at: report.created_at }] }); persist();
    return { ...report, tracking_token: tok };
  },

  async getReport({ id, token: tok, signal }) {
    await gate(800, signal);
    const ref = String(id).trim().toLowerCase();
    const matches = [...store.keys()].filter(key => key.slice(0, 8) === ref);
    const row = store.get(matches.length === 1 ? matches[0] : ref);
    if (!row) throw new ServiceError({ kind: 'not_found', status: 404, code: 'NOT_FOUND', message: 'Report not found' });
    if (row.token !== String(tok).trim()) throw new ServiceError({ kind: 'auth', status: 403, code: 'FORBIDDEN', message: 'Invalid tracking token' });
    return { ...row.report, history: row.history };
  },

  /** DEMO ONLY: plays the operations team (M04) moving the report forward. */
  async demoAdvance(id) {
    const row = store.get(id);
    if (!row) return null;
    const steps = ['new', 'assigned', 'in_progress', 'resolved'];
    const next = steps[Math.min(steps.length - 1, steps.indexOf(row.report.status) + 1)];
    if (next !== row.report.status) { row.report = { ...row.report, status: next }; row.history.push({ status: next, at: new Date().toISOString() }); persist(); }
    return { ...row.report, history: row.history };
  },
};
