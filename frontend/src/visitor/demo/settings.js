/**
 * Demo controls (scenario + simulated permissions). Demo mode only.
 * scenario: auto | unknown | unavailable | network | slow
 * mic / camera / gps: simulated | device | denied
 */
const KEY = 'nidaa.demo.settings';
const DEFAULTS = { scenario: 'auto', mic: 'simulated', camera: 'simulated', gps: 'simulated' };
let state = (() => { try { return { ...DEFAULTS, ...JSON.parse(sessionStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; } })();
const subs = new Set();
export const getDemo = () => state;
export function setDemo(patch) {
  state = { ...state, ...patch };
  try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  subs.forEach((f) => f(state));
}
export const resetDemo = () => setDemo({ ...DEFAULTS });
export const subscribeDemo = (f) => { subs.add(f); return () => subs.delete(f); };
export const DEMO_DEFAULTS = DEFAULTS;
