import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', 'src');
const css = readFileSync(join(root, 'ui', 'tokens.css'), 'utf8');

function block(selector) {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf('\n}', start));
  return Object.fromEntries([...body.matchAll(/(--nidaa-[\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]]));
}
const light = block(':root');
const dark = { ...light, ...block("[data-theme='dark']") };

function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// Text / background pairs the UI actually uses.
const PAIRS = [
  ['--nidaa-text', '--nidaa-bg'], ['--nidaa-text', '--nidaa-surface'], ['--nidaa-text', '--nidaa-surface-2'],
  ['--nidaa-text', '--nidaa-surface-hover'], ['--nidaa-text', '--nidaa-surface-selected'],
  ['--nidaa-text-muted', '--nidaa-surface'], ['--nidaa-text-muted', '--nidaa-bg'], ['--nidaa-text-muted', '--nidaa-surface-2'],
  ['--nidaa-on-primary', '--nidaa-primary'], ['--nidaa-primary', '--nidaa-surface'],
  ['--nidaa-topbar-text', '--nidaa-topbar-bg'], ['--nidaa-topbar-muted', '--nidaa-topbar-bg'],
  ...['urgent', 'high', 'normal'].map((p) => [`--nidaa-pri-${p}-text`, `--nidaa-pri-${p}-soft`]),
  ...['new', 'assigned', 'in_progress', 'resolved'].map((s) => [`--nidaa-st-${s}-text`, `--nidaa-st-${s}-soft`]),
  ...['info', 'warn', 'error', 'success'].map((f) => [`--nidaa-${f}-text`, `--nidaa-${f}-soft`]),
];

describe.each([['light', light], ['dark', dark]])('%s theme contrast (WCAG AA)', (_name, theme) => {
  it.each(PAIRS)('%s on %s >= 4.5:1', (fg, bg) => {
    expect(theme[fg], fg).toMatch(/^#/);
    expect(theme[bg], bg).toMatch(/^#/);
    expect(ratio(theme[fg], theme[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('raw values live only in tokens.css', () => {
  const files = [];
  const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); });
  walk(root);
  const checked = files.filter((f) => /\.(css|jsx?|mjs)$/.test(f) && !f.endsWith('tokens.css'));
  it.each(checked.map((f) => [f.slice(root.length + 1)]))('%s has no hex colors, rgb() or font families', (rel) => {
    const src = readFileSync(join(root, rel), 'utf8');
    expect(src).not.toMatch(/(?<![&\w])#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/i); // hex colors (not HTML entities like &#39;)
    expect(src).not.toMatch(/rgba?\(/);
    expect(src).not.toMatch(/font-family:(?!\s*(?:var|inherit))/);
  });
  it('both themes define the same variables', () => {
    const darkKeys = Object.keys(block("[data-theme='dark']"));
    for (const k of darkKeys) expect(light).toHaveProperty(k);
  });
});
