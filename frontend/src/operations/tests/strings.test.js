import { describe, it, expect } from 'vitest';
import { GLOSSARY, STRINGS } from '../src/strings.js';
import { languageName, makeT } from '../src/i18n.js';

// Placeholders like {n} and {col} are code, not wording.
const stripPlaceholders = (s) => s.replace(/\{[a-z]+\}/gi, '');
// The language switch shows the target language's own name on purpose.
const LATIN_ALLOWED = new Set(['langToggle']);

describe('strings (src/strings.js is the single source of wording)', () => {
  it('Arabic and English define exactly the same keys', () => {
    expect(Object.keys(STRINGS.ar).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });

  it('Arabic strings contain no English words', () => {
    const offenders = Object.entries(STRINGS.ar)
      .filter(([k, v]) => !LATIN_ALLOWED.has(k) && /[A-Za-z]/.test(stripPlaceholders(v)))
      .map(([k, v]) => `${k}: ${v}`);
    expect(offenders).toEqual([]);
  });

  it('Arabic strings use the glossary terms, never the listed alternatives', () => {
    const offenders = [];
    for (const term of GLOSSARY) {
      for (const bad of term.avoid ?? []) {
        for (const [k, v] of Object.entries(STRINGS.ar)) if (v.includes(bad)) offenders.push(`${k} uses «${bad}» instead of «${term.ar}»`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the glossary covers the required terms with one Arabic word each', () => {
    const keys = GLOSSARY.map((g) => g.key);
    for (const k of ['report', 'priority', 'urgent', 'assigned', 'simulation', 'approximate']) expect(keys).toContain(k);
    const ar = Object.fromEntries(GLOSSARY.map((g) => [g.key, g.ar]));
    expect(ar.simulation).toBe('محاكاة');
    expect(STRINGS.ar.simulationTag).toBe('محاكاة');
    expect(STRINGS.ar.pri_urgent).toBe(ar.urgent);
    expect(STRINGS.ar.st_assigned).toBe(ar.assigned);
    expect(STRINGS.ar.approxBadge).toBe(ar.approximate);
  });

  it('no string shows a numeric emergency number', () => {
    for (const lang of ['ar', 'en']) {
      expect(STRINGS[lang].simulationBanner).not.toMatch(/\d/);
    }
    expect(JSON.stringify(STRINGS)).not.toMatch(/\b(911|112|997|998|999)\b/);
  });

  it('fills placeholders', () => {
    expect(makeT('ar')('sortBy', { col: 'الأولوية' })).toBe('ترتيب حسب الأولوية');
  });
});

describe('languageName', () => {
  const tAr = makeT('ar');
  const tEn = makeT('en');
  it('names languages in the UI language', () => {
    expect(languageName('tr', 'ar', tAr)).toBe('التركية');
    expect(languageName('tr', 'en', tEn)).toBe('Turkish');
    expect(languageName('ar', 'ar', tAr)).toBe('العربية');
  });
  it('falls back for unknown or missing codes instead of showing them', () => {
    expect(languageName('und', 'ar', tAr)).toBe('لغة غير معروفة');
    expect(languageName('', 'en', tEn)).toBe('Unknown language');
    expect(languageName(null, 'en', tEn)).toBe('Unknown language');
  });
});
