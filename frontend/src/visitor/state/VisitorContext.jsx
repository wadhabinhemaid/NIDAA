import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { strings } from '../i18n/strings.js';
import { LANGUAGES, transition } from '../../shared/ui/index.js';

const Ctx = createContext(null);
const LANG_KEY = 'nidaa.lang';
const RECENT_KEY = 'nidaa.recentReport';
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode / sandbox */ } },
};

// Plain-word hash routes (#home) — work inside sandboxed previews and need no server rewrites.
export const ROUTES = ['splash', 'language', 'choose', 'business', 'home', 'group', 'voice', 'text', 'camera', 'analysis', 'location', 'review', 'sent', 'track', 'emergency', 'states'];
const ORDER = { splash: 0, language: 1, home: 2, voice: 3, text: 3, camera: 4, analysis: 5, location: 6, review: 7, sent: 8, track: 9, emergency: 3, states: 3 };
const readRoute = () => { const r = window.location.hash.replace(/^#\/?/, ''); return ROUTES.includes(r) ? r : 'splash'; };

const EMPTY_DRAFT = {
  text: '', audio: null, audioUrl: null, assistance: null,
  image: null, imageUrl: null, demoPhotoId: null,
  gps: null,               // device position after explicit consent ({lat,lng,accuracy,demo?})
  location: null,          // /location/analyze response, untouched
  confirmedLocation: null, // {lat,lng,kind:'landmark'|'candidate'|'gps'|'manual',name}
  locationDecided: false,
  report: null,
};

export function VisitorProvider({ children }) {
  const [lang, setLangState] = useState(() => store.get(LANG_KEY) || null);
  const [route, setRoute] = useState(readRoute);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [recent, setRecentState] = useState(() => { try { return JSON.parse(store.get(RECENT_KEY)); } catch { return null; } });
  const meta = LANGUAGES.find((l) => l.code === (lang || 'ar'));

  useEffect(() => { document.documentElement.lang = meta.code; document.documentElement.dir = meta.dir; }, [meta]);
  useEffect(() => {
    const onHash = () => { const r = readRoute(); transition(() => setRoute(r), 'back'); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((r, { replace = false } = {}) => {
    const dir = (ORDER[r] ?? 5) >= (ORDER[readRoute()] ?? 0) ? 'forward' : 'back';
    try { if (replace) window.history.replaceState(null, '', `#${r}`); else window.history.pushState(null, '', `#${r}`); } catch { /* sandbox */ }
    transition(() => setRoute(r), dir);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => document.getElementById('nd-main-heading')?.focus({ preventScroll: true }));
  }, []);

  const setLang = useCallback((l) => { setLangState(l); store.set(LANG_KEY, l); }, []);
  const patchDraft = useCallback((p) => setDraft((d) => ({ ...d, ...(typeof p === 'function' ? p(d) : p) })), []);
  const resetDraft = useCallback(() => setDraft(EMPTY_DRAFT), []);
  const setRecent = useCallback((r) => { setRecentState(r); store.set(RECENT_KEY, r ? JSON.stringify(r) : null); }, []);
  const t = useCallback((key, vars) => {
    let s = (strings[lang || 'ar'] || strings.en)[key] ?? strings.en[key] ?? key;
    if (vars) Object.entries(vars).forEach(([k, v]) => { s = s.replace(`{${k}}`, v); });
    return s;
  }, [lang]);

  const value = useMemo(() => ({ lang: meta.code, hasChosenLang: !!lang, dir: meta.dir, setLang, t, route, go, draft, patchDraft, resetDraft, recent, setRecent }),
    [meta, lang, setLang, t, route, go, draft, patchDraft, resetDraft, recent, setRecent]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useVisitor = () => useContext(Ctx);
