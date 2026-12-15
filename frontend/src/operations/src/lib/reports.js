// Pure report logic: enums, sorting, filtering, map eligibility, secret stripping.
// Enum values mirror the NIDAA v1 contract (playbook V2 p.9); see contract/report.schema.json.

export const CATEGORIES = ['lost', 'mobility', 'medical', 'security', 'other'];
export const PRIORITIES = ['normal', 'high', 'urgent'];
export const REPORT_STATUSES = ['new', 'assigned', 'in_progress', 'resolved'];
export const ROUTES = ['visitor_support', 'mobility_support', 'medical_support', 'security_support', 'manual_review'];

const PRIORITY_RANK = { urgent: 2, high: 1, normal: 0 };
const STATUS_RANK = { new: 0, assigned: 1, in_progress: 2, resolved: 3 };
const time = (r) => Date.parse(r.created_at) || 0;

/** Sortable columns. Default: priority, descending (urgent first), newest first within a priority. */
export const SORT_KEYS = ['priority', 'time', 'status'];
export const DEFAULT_SORT = { key: 'priority', dir: 'desc' };

const COMPARE = {
  priority: (a, b) => (PRIORITY_RANK[a.assistance.priority] ?? -1) - (PRIORITY_RANK[b.assistance.priority] ?? -1),
  time: (a, b) => time(a) - time(b),
  status: (a, b) => (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9),
};

/** Sort by {key, dir}; ties fall back to urgent-first, then newest-first. Does not mutate. */
export function sortReports(reports, { key = 'priority', dir = 'desc' } = DEFAULT_SORT) {
  const sign = dir === 'asc' ? 1 : -1;
  const primary = COMPARE[key] ?? COMPARE.priority;
  return [...reports].sort(
    (a, b) => sign * primary(a, b) || -COMPARE.priority(a, b) || time(b) - time(a),
  );
}

/**
 * filters: { category, priority, status, query } ('' = all). query is a case-insensitive
 * substring match over the visitor text, translation, reply, landmark name and report id.
 */
export function filterReports(reports, { category = '', priority = '', status = '', query = '' } = {}) {
  const q = query.trim().toLowerCase();
  return reports.filter((r) => {
    if (category && r.assistance.category !== category) return false;
    if (priority && r.assistance.priority !== priority) return false;
    if (status && r.status !== status) return false;
    if (!q) return true;
    const hay = [r.id, r.assistance.original_text, r.assistance.arabic_text, r.assistance.reply, r.location?.landmark_name]
      .filter(Boolean)
      .join('\n')
      .toLowerCase();
    return hay.includes(q);
  });
}

/** Counts for the summary cards, always over the full (unfiltered) list. */
export function summarize(reports) {
  return {
    total: reports.length,
    urgent: reports.filter((r) => r.assistance.priority === 'urgent').length,
    unassigned: reports.filter((r) => r.status === 'new').length,
    resolved: reports.filter((r) => r.status === 'resolved').length,
  };
}

const isCoord = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * How (and whether) a report may be drawn on the map. Never invents coordinates.
 *  - 'landmark': location.status === 'matched' with landmark coordinates -> APPROXIMATE.
 *  - 'gps':      location.source === 'gps' with device coordinates (the contract sets
 *                status 'unknown' when no landmark is recognised, but the coordinates are real).
 *  - null:       everything else, including any report with null lat/lng. List only.
 */
export function mapPlacement(report) {
  const loc = report.location;
  if (!loc || !isCoord(loc.lat) || !isCoord(loc.lng)) return null;
  if (loc.source === 'gps') return 'gps';
  if (loc.status === 'matched') return 'landmark';
  return null;
}

export function mappableReports(reports) {
  return reports.filter((r) => mapPlacement(r) !== null);
}

/** created_at rendered as UTC ISO 8601 to the second; falls back to the raw value if unparsable. */
export function formatUtc(iso) {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? String(iso) : new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** created_at in local Madinah time (Asia/Riyadh, UTC+3, Gregorian calendar, Latin digits). */
export function formatRiyadh(iso, lang = 'ar') {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return String(iso);
  const locale = lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB';
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'Asia/Riyadh',
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(t));
}

/** True when the visitor wrote in Arabic, so the Arabic translation would only repeat the original. */
export const isArabicLanguage = (code) => /^ar(\b|[-_])/i.test(code || '');

/**
 * Remove any token/secret-like field anywhere in a payload before it reaches state, the DOM or logs.
 * The visitor tracking_token (and any other *token* field) must never be shown on the staff side (playbook V2 p.9).
 */
export function stripSecrets(value) {
  if (Array.isArray(value)) return value.map(stripSecrets);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (/token|secret|password/i.test(k)) continue;
      out[k] = stripSecrets(v);
    }
    return out;
  }
  return value;
}
