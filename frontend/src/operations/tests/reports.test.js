import { describe, it, expect } from 'vitest';
import fixtures from '../fixtures/reports.dev.json';
import { sortReports, filterReports, mapPlacement, mappableReports, stripSecrets, formatUtc, formatRiyadh, summarize, isArabicLanguage } from '../src/lib/reports.js';
import { buildHandoffLines, buildHandoffSummary, describeLocation, unitKeyForRoute } from '../src/lib/handoff.js';
import { makeT } from '../src/i18n.js';

const R = fixtures.reports;
const mk = (id, priority, created_at, location = {}) => ({
  id, created_at, status: 'new',
  assistance: { priority, category: 'other' },
  location: { status: 'unknown', source: 'none', lat: null, lng: null, ...location },
});

describe('sortReports', () => {
  it('puts urgent first, then high, then normal, newest first within a priority', () => {
    const out = sortReports([
      mk('a', 'normal', '2026-12-15T10:00:00Z'),
      mk('b', 'urgent', '2026-12-15T08:00:00Z'),
      mk('c', 'high', '2026-12-15T09:00:00Z'),
      mk('d', 'urgent', '2026-12-15T09:30:00Z'),
    ]);
    expect(out.map((r) => r.id)).toEqual(['d', 'b', 'c', 'a']);
  });
  it('does not mutate the input', () => {
    const input = [mk('a', 'normal', '2026-12-15T10:00:00Z'), mk('b', 'urgent', '2026-12-15T08:00:00Z')];
    sortReports(input);
    expect(input[0].id).toBe('a');
  });
});

describe('filterReports', () => {
  it('filters by category and priority, empty string means all', () => {
    expect(filterReports(R, {}).length).toBe(R.length);
    expect(filterReports(R, { category: 'medical' }).map((r) => r.id)).toEqual([R[1].id]);
    expect(filterReports(R, { priority: 'high' }).length).toBe(2);
    expect(filterReports(R, { category: 'security', priority: 'normal' })).toEqual([]);
  });
  it('filters by report status', () => {
    expect(filterReports(R, { status: 'new' }).map((r) => r.id)).toEqual([R[0].id, R[2].id]);
  });
  it('searches text, translation, landmark and id, case-insensitively', () => {
    expect(filterReports(R, { query: 'kaybol' }).map((r) => r.id)).toEqual([R[0].id]);
    expect(filterReports(R, { query: 'كرسي' }).map((r) => r.id)).toEqual([R[2].id]);
    expect(filterReports(R, { query: 'quba' }).map((r) => r.id)).toEqual([R[3].id]);
    expect(filterReports(R, { query: '4e05' }).map((r) => r.id)).toEqual([R[4].id]);
    expect(filterReports(R, { query: '   ' })).toHaveLength(R.length);
  });
});

describe('summarize', () => {
  it('counts total, urgent, unassigned (new) and resolved over the full list', () => {
    expect(summarize(R)).toEqual({ total: 5, urgent: 1, unassigned: 2, resolved: 1 });
  });
});

describe('mapPlacement — never fabricate coordinates', () => {
  it('matched landmark with coordinates is drawn as approximate landmark', () => {
    expect(mapPlacement(R[0])).toBe('landmark');
    expect(mapPlacement(R[3])).toBe('landmark'); // fused + matched
  });
  it('gps source with real coordinates is drawn as gps', () => {
    expect(mapPlacement(R[1])).toBe('gps');
  });
  it('unknown location with null lat/lng is list-only', () => {
    expect(mapPlacement(R[2])).toBeNull();
    expect(mapPlacement(R[4])).toBeNull();
  });
  it('null coordinates are never mapped, even when status says matched', () => {
    expect(mapPlacement(mk('x', 'normal', '', { status: 'matched', source: 'visual' }))).toBeNull();
    expect(mapPlacement(mk('y', 'normal', '', { source: 'gps', lat: 24.4, lng: null }))).toBeNull();
  });
  it('unknown visual result with stray coordinates is not mapped', () => {
    expect(mapPlacement(mk('z', 'normal', '', { status: 'unknown', source: 'visual', lat: 24.4, lng: 39.6 }))).toBeNull();
  });
  it('mappableReports keeps only placeable reports', () => {
    expect(mappableReports(R).map((r) => r.id)).toEqual([R[0].id, R[1].id, R[3].id]);
  });
});

describe('stripSecrets', () => {
  it('removes tracking token fields at any depth and keeps the rest', () => {
    const out = stripSecrets({ id: '1', tracking_token: 's3cret', nested: [{ trackingToken: 'x', ok: 1 }] });
    expect(out).toEqual({ id: '1', nested: [{ ok: 1 }] });
    expect(JSON.stringify(out)).not.toContain('s3cret');
  });
});

describe('formatUtc', () => {
  it('renders UTC ISO 8601', () => {
    expect(formatUtc('2026-12-15T11:10:00+03:00')).toBe('2026-12-15T08:10:00Z');
    expect(formatUtc('not a date')).toBe('not a date');
  });
  it('renders local Asia/Riyadh time (UTC+3), Gregorian, Latin digits', () => {
    expect(formatRiyadh('2026-12-15T08:10:00Z', 'en')).toMatch(/15 Dec 2026.*11:10/);
    const ar = formatRiyadh('2026-12-15T22:30:00Z', 'ar');
    expect(ar).toContain('16');
    expect(ar).toContain('01:30');
    expect(ar).toContain('2026');
  });
});

describe('isArabicLanguage', () => {
  it.each([['ar', true], ['ar-SA', true], ['AR', true], ['arn', false], ['en', false], ['', false], [null, false]])('%s -> %s', (c, v) =>
    expect(isArabicLanguage(c)).toBe(v));
});

describe('simulated handoff summary', () => {
  const t = makeT('en');
  it('maps every contract route to a responsible unit label', () => {
    for (const r of ['visitor_support', 'mobility_support', 'medical_support', 'security_support', 'manual_review']) {
      expect(t(unitKeyForRoute(r))).not.toBe(unitKeyForRoute(r));
    }
  });
  it('includes category, priority, original text, Arabic text and approximate location', () => {
    // Bidi isolates (U+2068/U+2069) keep mixed Arabic/English/Turkish from scrambling when pasted.
    const raw = buildHandoffSummary(R[0], t, 'en');
    expect(raw).toContain('\u2068');
    const s = raw.replace(/[\u2068\u2069]/g, '');
    expect(s).toContain('SIMULATION');
    expect(s).toContain('Visitor services team');
    expect(s).toContain('Category: Lost');
    expect(s).toContain('Priority: Normal');
    expect(s).toContain('Kayboldum');
    expect(s).toMatch(/Original text \(Turkish\): Kayboldum/);
    expect(s).toContain('أنا تائه');
    expect(s).toContain('Approximate (landmark): Al-Masjid an-Nabawi (24.4672, 39.6111)');
  });
  it('returns one label/value pair per line, one per field', () => {
    const lines = buildHandoffLines(R[0], t, 'en');
    expect(lines.length).toBeGreaterThanOrEqual(7);
    lines.forEach((l) => { expect(typeof l.label).toBe('string'); expect(typeof l.value).toBe('string'); });
    expect(lines.at(-1).value).toBe(R[0].id);
  });
  it('never adds coordinates for an unknown location', () => {
    expect(describeLocation(R[2], t)).toBe('Unknown');
    expect(buildHandoffSummary(R[2], t)).not.toMatch(/\d+\.\d{3,}/);
  });
  it('labels GPS-only locations as visitor GPS', () => {
    expect(describeLocation(R[1], t).replace(/[\u2068\u2069]/g, '')).toBe('Visitor GPS: (24.4689, 39.6142)');
  });
});
