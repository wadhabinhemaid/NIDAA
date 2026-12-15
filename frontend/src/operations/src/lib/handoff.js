// SIMULATED routing helpers. Nothing here contacts any agency; the summary is text for a human to copy.
import { mapPlacement } from './reports.js';
import { languageName } from '../i18n.js';
import { isolate, labelValue } from './bidi.js';

/** Responsible unit key per contract route (string key `unit_<route>`). */
export const unitKeyForRoute = (route) => `unit_${route}`;

/** Human-readable location line; never adds coordinates the backend did not return. */
export function describeLocation(report, t) {
  const loc = report.location;
  const placement = mapPlacement(report);
  const coords = isolate(`(${loc.lat}, ${loc.lng})`);
  if (placement === 'landmark') return `${labelValue(t('approxShort'), loc.landmark_name ?? '—')} ${coords}`;
  if (placement === 'gps') return `${t('gpsShort')}: ${coords}`;
  return t('unknownShort');
}

/**
 * The handoff as separate lines of {label, value}. Rendered one element per line with dir="auto";
 * each value is wrapped in FSI … PDI (see lib/bidi.js) so Arabic labels and Turkish/English values
 * never reorder each other or move the colon.
 */
export function buildHandoffLines(report, t, lang = 'ar') {
  const a = report.assistance;
  return [
    { label: t('simulationTag'), value: t('handoffTitle') },
    { label: t('unitLabel'), value: t(unitKeyForRoute(a.route)) },
    { label: t('colCategory'), value: t(`cat_${a.category}`) },
    { label: t('colPriority'), value: t(`pri_${a.priority}`) },
    { label: `${t('originalText')} (${languageName(a.language, lang, t)})`, value: a.original_text },
    { label: t('arabicText'), value: a.arabic_text || '—' },
    { label: t('location'), value: describeLocation(report, t) },
    { label: t('reportId'), value: report.id },
  ];
}

/** Plain text for the clipboard: one line per field, "label: ⁨value⁩" (value isolated, label bare). */
export function buildHandoffSummary(report, t, lang = 'ar') {
  return buildHandoffLines(report, t, lang)
    .map((l) => labelValue(l.label, l.value))
    .join('\n');
}
