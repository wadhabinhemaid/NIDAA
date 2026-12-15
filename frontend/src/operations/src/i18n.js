import { createContext, useContext } from 'react';
import { STRINGS } from './strings.js';

export { STRINGS };

export const LangContext = createContext({ lang: 'ar', t: (k) => STRINGS.ar[k] ?? k });
export const useT = () => useContext(LangContext);

/** t(key, vars?) — vars fill {name} placeholders. Wording lives in strings.js. */
export function makeT(lang) {
  return (key, vars) => {
    let s = STRINGS[lang]?.[key] ?? STRINGS.en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
    return s;
  };
}

/** Language code -> name in the UI language (e.g. "tr" -> "التركية"), never a raw code in Arabic text. */
export function languageName(code, lang, t) {
  if (!code || code === 'und') return t('unknownLanguage');
  try {
    const name = new Intl.DisplayNames([lang === 'ar' ? 'ar' : 'en'], { type: 'language' }).of(code);
    return name && name.toLowerCase() !== code.toLowerCase() ? name : t('unknownLanguage');
  } catch {
    return t('unknownLanguage');
  }
}
