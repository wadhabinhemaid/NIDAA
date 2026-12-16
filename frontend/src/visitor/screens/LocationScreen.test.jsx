import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import LocationScreen from './LocationScreen.jsx';

const state = vi.hoisted(() => ({ draft: {}, patchDraft: vi.fn(), go: vi.fn(), t: k => k }));
vi.mock('../state/VisitorContext.jsx', () => ({ useVisitor: () => state }));
vi.mock('../services/index.js', () => ({ isDemo: false }));
vi.mock('../components/Shell.jsx', () => ({ default: ({ children }) => children }));
vi.mock('../components/LocationMap.jsx', () => ({
  default: ({ markers }) => <output>{JSON.stringify(markers)}</output>,
}));
vi.mock('../../shared/ui/index.js', () => ({
  GlassSurface: ({ children }) => children, NidaaOrb: () => null,
  PrimaryButton: ({ children, onClick }) => <button onClick={onClick}>{children}</button>,
}));

let root;
const el = document.createElement('div');
const click = label => act(() => {
  [...el.querySelectorAll('button')].find(b => b.textContent === label).click();
});
function open(getCurrentPosition) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });
  root = createRoot(el);
  act(() => root.render(<StrictMode><LocationScreen /></StrictMode>));
}
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const success = cb => cb({ coords: { latitude: 24.45, longitude: 39.61, accuracy: 12 } });

it('locates once and waits for confirmation before saving GPS', () => {
  const locate = vi.fn(success);
  open(locate);
  expect(locate).toHaveBeenCalledTimes(1);
  expect(JSON.parse(el.querySelector('output').textContent)[0]).toMatchObject({ kind: 'gps', lat: 24.45 });
  expect(state.patchDraft).not.toHaveBeenCalled();
  click('confirmLocation');
  expect(state.patchDraft.mock.calls[0][0].gps.lng).toBe(39.61);
});
it('discards GPS when skipped', () => {
  open(success);
  click('continueNoLocation');
  expect(state.patchDraft.mock.calls[0][0].gps).toBeNull();
});
it('offers walking directions without embedding device coordinates in the link', () => {
  open(success);
  const url = new URL(el.querySelector('.v-directions__walk').href);
  expect(url.hostname).toBe('www.google.com');
  expect(url.searchParams.get('destination')).toContain('باب مكة 37');
  expect(url.searchParams.get('travelmode')).toBe('walking');
  expect(url.searchParams.has('origin')).toBe(false);
  const select = el.querySelector('select');
  act(() => { select.value = 'other'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(el.querySelector('.v-directions__walk')).toBeNull();
});
it('allows manual selection and retry after denial', () => {
  open(vi.fn().mockImplementationOnce((ok, fail) => fail({ code: 1 })).mockImplementation(success));
  expect(el.textContent).toContain('placePin');
  click('retry');
  expect(el.textContent).toContain('gpsOnlyTitle');
});
