import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import LanguageSelector, { LANGUAGES } from '../../shared/ui/LanguageSelector.jsx';
import { VisitorProvider, useVisitor } from '../state/VisitorContext.jsx';
import { strings } from './strings.js';

function Picker() {
  const { lang, setLang, t } = useVisitor();
  return <><LanguageSelector value={lang} onChange={setLang} /><output>{t('welcome')}</output></>;
}

it.each(LANGUAGES.slice(3))('selects and restores $code with complete visitor copy', ({code, dir}) => {
  const copy = strings[code];
  expect(Object.keys(strings.en).filter(key => !copy[key]?.trim())).toEqual([]);
  expect(copy.emergencyCardSub).toMatch(/911.*997/);
  expect(copy.stepOf).toContain('{n}');
  expect(copy.chars).toContain('{n}');
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const el = document.createElement('div');
  const root = createRoot(el);
  try {
    act(() => root.render(<VisitorProvider><Picker /></VisitorProvider>));
    act(() => el.querySelector('[data-code="' + code + '"]').click());
    expect(localStorage.getItem('nidaa.lang')).toBe(code);
    act(() => root.render(<VisitorProvider key="reload"><Picker /></VisitorProvider>));
    expect(document.documentElement.lang).toBe(code);
    expect(document.documentElement.dir).toBe(dir);
    expect(el.querySelector('output').textContent).toBe(copy.welcome);
  } finally {
    act(() => root.unmount());
    localStorage.removeItem('nidaa.lang');
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});
