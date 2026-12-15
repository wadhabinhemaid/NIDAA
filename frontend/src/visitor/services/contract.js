/**
 * NIDAA API contract v1 — aligned with the team repository (read-only review, commit 0baf678):
 *   contracts/openapi.yaml, contracts/schemas/*.json, backend/main.py, backend/analysis.py
 * Everything the frontend assumes about the backend lives in this file.
 */
export const API_PREFIX = '/api/v1';

export const ENDPOINTS = {
  health: `${API_PREFIX}/health`,                         // GET
  analyzeAssistance: `${API_PREFIX}/assistance/analyze`,  // POST multipart: language + (text XOR audio)
  analyzeLocation: `${API_PREFIX}/location/analyze`,      // POST multipart: image and/or (lat AND lng)
  createReport: `${API_PREFIX}/reports`,                  // POST multipart: language + (text XOR audio) + image? + lat/lng?  → 201 Created
  getReport: (id) => `${API_PREFIX}/reports/${encodeURIComponent(id)}`, // GET, Authorization: Bearer <tracking_token>
};

/** Multipart field names (backend/analysis.py request_input / position). */
export const FIELDS = { language: 'language', text: 'text', audio: 'audio', image: 'image', lat: 'lat', lng: 'lng' };

/** POST /reports returns the visitor's secret here (contracts/schemas/created.json). */
export const TRACKING_TOKEN_KEY = 'tracking_token';

/** Visitor auth for GET /reports/{id}: `Authorization: Bearer <tracking_token>` (backend/main.py `token`). */
export const authHeader = (token) => ({ Authorization: `Bearer ${token}` });

/** Backend limits (README "التكامل المقترح"): PCM WAV ≤ 60 s, JPEG/PNG ≤ 12 MP, ≤ 5 MiB per file, text ≤ 4000 chars. */
export const LIMITS = { maxFileBytes: 5 * 1024 * 1024, maxAudioSeconds: 60, maxTextChars: 4000, imageMaxEdge: 1600, imageQuality: 0.85, wavSampleRate: 16000 };

/** Enums (backend/models.py). Unknown server values are shown verbatim, never coerced. */
export const CATEGORY = ['lost', 'mobility', 'medical', 'security', 'other'];
export const PRIORITY = ['normal', 'high', 'urgent'];
export const LOCATION_SOURCE = ['visual', 'gps', 'fused', 'none'];
export const REPORT_STATUS = ['new', 'assigned', 'in_progress', 'resolved'];

/** Engines time out after 15 s server-side; allow headroom for upload. */
export const TIMEOUTS = { analyze: 30000, location: 30000, report: 45000, get: 15000, health: 5000 };

/**
 * NOT IN CONTRACT — a location the visitor corrected by hand. The backend's `position`
 * accepts only device lat/lng (and re-runs analysis), so manual corrections are NOT sent
 * as lat/lng. Set field names here once M02 adds them.
 */
export const CONFIRMED_LOCATION_FIELDS = null;
