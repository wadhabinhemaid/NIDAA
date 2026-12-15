import { useT } from '../i18n.js';

/** live: null (signed out) | 'ok' | 'error'. lastUpdated: ISO string or null. */
export function TopBar({ live, lastUpdated, onToggleLang, onLogout, theme, onToggleTheme }) {
  const { t, lang } = useT();
  return (
    <header className="ops-topbar">
      <div className="ops-topbar__brand">
        <span className="ops-topbar__logo" aria-hidden="true">ن</span>
        <h1>
          {t('title')} <span className="ops-topbar__sub">{t('subtitle')}</span>
        </h1>
      </div>
      <div className="ops-topbar__right">
        {live && (
          <div className={`ops-live ops-live--${live}`} data-testid="live-indicator">
            <span className="ops-live__pulse" aria-hidden="true" />
            <span>{live === 'ok' ? t('live') : t('liveError')}</span>
            <span className="ops-live__time">
              {t('lastUpdated')} ({t('utc')}): <time dir="ltr" dateTime={lastUpdated ?? undefined}>{lastUpdated ? lastUpdated.slice(11, 19) : t('never')}</time>
            </span>
          </div>
        )}
        <button
          type="button"
          className="ops-topbar__btn"
          onClick={onToggleTheme}
          aria-pressed={theme === 'dark'}
          data-testid="theme-toggle"
        >
          <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span> {theme === 'dark' ? t('themeLight') : t('themeDark')}
        </button>
        <button type="button" className="ops-topbar__btn" onClick={onToggleLang} aria-label={t('langToggleLabel')} lang={lang === 'ar' ? 'en' : 'ar'}>
          {t('langToggle')}
        </button>
        {onLogout && (
          <button type="button" className="ops-topbar__btn" onClick={onLogout}>
            {t('logout')}
          </button>
        )}
      </div>
    </header>
  );
}
