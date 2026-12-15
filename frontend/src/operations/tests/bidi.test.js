import { describe, it, expect } from 'vitest';
import fixtures from '../fixtures/reports.dev.json';
import { FSI, PDI, isolate, labelValue, stripIsolates } from '../src/lib/bidi.js';
import { buildHandoffSummary } from '../src/lib/handoff.js';
import { makeT } from '../src/i18n.js';

const R = fixtures.reports;
const ARABIC = /[؀-ۿ]/;
const LATIN = /[A-Za-z]/;

/**
 * Paragraph direction the way the Unicode Bidi Algorithm (rule P2) and dir="auto" find it:
 * the first strong letter that is NOT inside an isolate decides; none -> left-to-right.
 */
function paragraphDirection(line) {
  let depth = 0;
  for (const ch of line) {
    if ('⁦⁧⁨'.includes(ch)) depth++;
    else if (ch === PDI) depth = Math.max(0, depth - 1);
    else if (depth === 0 && ARABIC.test(ch)) return 'rtl';
    else if (depth === 0 && LATIN.test(ch)) return 'ltr';
  }
  return 'ltr';
}

describe('directional isolates', () => {
  it('wraps a value in FSI … PDI', () => {
    expect(isolate('Kayboldum')).toBe(`${FSI}Kayboldum${PDI}`);
    expect(isolate(null)).toBe(`${FSI}${PDI}`);
  });

  it('Arabic label + English value: colon stays outside the isolate, line stays right-to-left', () => {
    const line = labelValue('النص الأصلي (الإنجليزية)', 'I lost my group near the big gate');
    expect(line).toBe(`النص الأصلي (الإنجليزية): ${FSI}I lost my group near the big gate${PDI}`);
    // The colon is between the bare label and the isolate, so the English run cannot pull it across.
    expect(line.indexOf(':')).toBeLessThan(line.indexOf(FSI));
    expect(paragraphDirection(line)).toBe('rtl');
    // Without the isolate the same line would also be rtl, but the English run would absorb
    // neutral punctuation next to it; with it, only the label's script is used to decide.
    expect(stripIsolates(line)).toBe('النص الأصلي (الإنجليزية): I lost my group near the big gate');
  });

  it('English label + Arabic value stays left-to-right', () => {
    expect(paragraphDirection(labelValue('Arabic translation', 'أنا تائه'))).toBe('ltr');
  });

  it('every copied handoff line isolates its value and keeps the label direction (Arabic UI)', () => {
    const lines = buildHandoffSummary(R[0], makeT('ar'), 'ar').split('\n');
    for (const line of lines) {
      expect(line).toMatch(new RegExp(`^[^${FSI}${PDI}]+: ${FSI}.*${PDI}$`, 'u'));
      expect(paragraphDirection(line)).toBe('rtl');
    }
    const original = lines.find((l) => l.startsWith('النص الأصلي'));
    expect(original).toBe(`النص الأصلي (التركية): ${FSI}${R[0].assistance.original_text}${PDI}`);
  });

  it('every copied handoff line is left-to-right in the English UI', () => {
    for (const line of buildHandoffSummary(R[0], makeT('en'), 'en').split('\n')) expect(paragraphDirection(line)).toBe('ltr');
  });

  it('isolates the landmark name and coordinates inside the location value too', () => {
    const loc = buildHandoffSummary(R[0], makeT('ar'), 'ar').split('\n').find((l) => l.startsWith('الموقع'));
    expect(loc).toContain(`${FSI}Al-Masjid an-Nabawi${PDI}`);
    expect(loc).toContain(`${FSI}(24.4672, 39.6111)${PDI}`);
  });
});
