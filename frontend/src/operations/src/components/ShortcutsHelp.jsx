import { useT } from '../i18n.js';

// Key caps are shown as <kbd> labels (as printed on the keyboard); the descriptions come from strings.js.
const SHORTCUTS = [
  { keys: ['↓'], label: 'kbNext' },
  { keys: ['↑'], label: 'kbPrev' },
  { keys: ['Esc'], label: 'kbClose' },
  { keys: ['/'], label: 'kbSearch' },
  { keys: ['?'], label: 'kbHelp' },
];

export function ShortcutsHelp({ open, onToggle }) {
  const { t } = useT();
  return (
    <div className="ops-shortcuts">
      <button type="button" className="ops-shortcuts__btn" aria-expanded={open} aria-controls="shortcuts-panel" onClick={onToggle}>
        <span aria-hidden="true">⌨</span> {t('shortcutsHint')} <kbd>?</kbd>
      </button>
      {open && (
        <div id="shortcuts-panel" className="ops-shortcuts__panel" role="dialog" aria-label={t('shortcutsTitle')} data-testid="shortcuts-panel">
          <strong>{t('shortcutsTitle')}</strong>
          <dl>
            {SHORTCUTS.map((s) => (
              <div key={s.label} className="ops-shortcuts__row">
                <dt>{s.keys.map((k) => <kbd key={k} dir="ltr">{k}</kbd>)}</dt>
                <dd>{t(s.label)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
