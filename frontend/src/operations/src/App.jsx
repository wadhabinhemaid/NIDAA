import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banner, Button, Card } from './ui/index.jsx';
import { LangContext, makeT, useT } from './i18n.js';
import { TopBar } from './components/TopBar.jsx';
import { LoginScreen } from './components/LoginScreen.jsx';
import { SummaryCards } from './components/SummaryCards.jsx';
import { FilterBar, EMPTY_FILTERS } from './components/FilterBar.jsx';
import { ReportList } from './components/ReportList.jsx';
import { ReportDrawer } from './components/ReportDrawer.jsx';
import { MapView } from './components/MapView.jsx';
import { Campaigns } from './components/Campaigns.jsx';
import { Toasts } from './components/Toasts.jsx';
import { ShortcutsHelp } from './components/ShortcutsHelp.jsx';
import { DEFAULT_SORT, filterReports, sortReports, summarize } from './lib/reports.js';
import './app.css';

const TOKEN_KEY = 'nidaa.ops.staffToken';
const THEME_KEY = 'nidaa.ops.theme'; // only 'light' | 'dark'; nothing sensitive
const AUTH_KINDS = new Set(['unauthorized', 'forbidden']);
const AUDIT_SHOWN = 5;
const FRESH_MS = 4000;
const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

function readTheme() {
  try { return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
}

export function App({ api, usingFixtures = false, pollMs = 3000 }) {
  const [lang, setLang] = useState('ar');
  const [theme, setTheme] = useState(readTheme);
  const t = useMemo(() => makeT(lang), [lang]);
  // sessionStorage: cleared when the tab closes; never written to logs or the URL.
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY));
  const [authError, setAuthError] = useState(null);
  const [liveInfo, setLiveInfo] = useState({ live: 'ok', lastUpdated: null });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('docTitle');
  }, [lang, t]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* private mode */ }
  }, [theme]);

  const login = (value) => {
    sessionStorage.setItem(TOKEN_KEY, value);
    setAuthError(null);
    setToken(value);
  };
  const logout = useCallback((reason = null) => {
    sessionStorage.removeItem(TOKEN_KEY);
    setAuthError(reason);
    setToken(null);
    setLiveInfo({ live: 'ok', lastUpdated: null });
  }, []);

  return (
    <LangContext.Provider value={{ lang, t }}>
      <div className="ops-app">
        <TopBar
          live={token ? liveInfo.live : null}
          lastUpdated={liveInfo.lastUpdated}
          onToggleLang={() => setLang(lang === 'ar' ? 'en' : 'ar')}
          onLogout={token ? () => logout() : null}
          theme={theme}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        />
        <div className="ops-banners">
          <Banner tone="warn" data-testid="simulation-banner">
            <span className="ops-sim-tag">{t('simulationTag')}</span> {t('simulationBanner')}
          </Banner>
          {usingFixtures && <Banner tone="info" data-testid="fixtures-banner">{t('fixturesBanner')}</Banner>}
        </div>
        {token ? (
          <Dashboard api={api} token={token} usingFixtures={usingFixtures} pollMs={pollMs} onAuthError={logout} onLiveChange={setLiveInfo} />
        ) : (
          <div className="ops-login-wrap">
            <LoginScreen key={authError ?? 'login'} api={api} onLogin={login} initialError={authError} />
          </div>
        )}
      </div>
    </LangContext.Provider>
  );
}

const isTypingTarget = (el) =>
  el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

function Dashboard({ api, token, usingFixtures, pollMs, onAuthError, onLiveChange }) {
  const { t } = useT();
  const [reports, setReports] = useState(null); // null = first load pending
  const [invalid, setInvalid] = useState(0);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState(DEFAULT_SORT);
  const [selectedId, setSelectedId] = useState(null);
  const [history, setHistory] = useState({}); // id -> [{from,to,at,by}] (this session only)
  const [audit, setAudit] = useState([]); // newest first
  const [unseen, setUnseen] = useState(() => new Set()); // arrived after first load, not opened yet
  const [fresh, setFresh] = useState(() => new Set()); // short highlight after arrival
  const [toasts, setToasts] = useState([]);
  const [busyIds, setBusyIds] = useState(() => new Set());
  const [helpOpen, setHelpOpen] = useState(false);
  const knownStatus = useRef(new Map());
  const loadedOnce = useRef(false);
  const seq = useRef(0);
  const inflight = useRef(false);
  const savedRevision = useRef(0);

  const addHistory = (id, entry) => setHistory((h) => ({ ...h, [id]: [...(h[id] ?? []), entry] }));
  const addAudit = (entry) => setAudit((a) => [{ seq: ++seq.current, at: nowIso(), ...entry }, ...a].slice(0, 50));
  const pushToast = useCallback((toast) => setToasts((ts) => [...ts, { id: ++seq.current, ...toast }].slice(-4)), []);
  const dismissToast = useCallback((id) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);

  const load = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    const revision = savedRevision.current;
    try {
      const res = await api.getReports(token);
      // A GET started before our PATCH completed can contain stale statuses.
      if (revision !== savedRevision.current) return;
      const arrivals = [];
      for (const r of res.reports) {
        const before = knownStatus.current.get(r.id);
        if (before === undefined && loadedOnce.current) arrivals.push(r);
        if (before && before !== r.status) addHistory(r.id, { from: before, to: r.status, at: nowIso(), by: 'observed' });
        knownStatus.current.set(r.id, r.status);
      }
      loadedOnce.current = true;
      if (arrivals.length) {
        const ids = arrivals.map((r) => r.id);
        setUnseen((s) => new Set([...s, ...ids]));
        setFresh((s) => new Set([...s, ...ids]));
        setTimeout(() => setFresh((s) => new Set([...s].filter((id) => !ids.includes(id)))), FRESH_MS);
        for (const r of arrivals) {
          pushToast({
            tone: 'new',
            title: t('toastNew'),
            body: `${t(`pri_${r.assistance.priority}`)} · ${t(`cat_${r.assistance.category}`)}`,
            reportId: r.id,
          });
        }
      }
      setReports(res.reports);
      setInvalid(res.invalid);
      setError(null);
      onLiveChange({ live: 'ok', lastUpdated: nowIso() });
    } catch (err) {
      if (AUTH_KINDS.has(err.kind)) onAuthError(err.kind);
      else {
        setError(err.kind || 'network'); // keep showing the last good data
        onLiveChange((l) => ({ ...l, live: 'error' }));
      }
    } finally {
      inflight.current = false;
    }
  }, [api, token, onAuthError, onLiveChange, pushToast, t]);

  useEffect(() => {
    load();
    const id = setInterval(load, pollMs);
    return () => clearInterval(id);
  }, [load, pollMs]);

  const select = useCallback((id) => {
    setSelectedId(id);
    if (id) setUnseen((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : s));
  }, []);

  const updateStatus = useCallback(
    async (id, status, { via = 'status', unit = null } = {}) => {
      const before = knownStatus.current.get(id);
      setBusyIds((s) => new Set([...s, id]));
      try {
        const updated = await api.patchReportStatus(token, id, status);
        savedRevision.current += 1;
        knownStatus.current.set(id, updated.status);
        setReports((rs) => rs.map((r) => (r.id === id ? updated : r)));
        if (before !== updated.status) addHistory(id, { from: before, to: updated.status, at: nowIso(), by: 'you' });
        addAudit({ reportId: id, from: before, to: updated.status, unit: via === 'routing' ? unit : null, via });
        return updated;
      } catch (err) {
        if (AUTH_KINDS.has(err.kind)) onAuthError(err.kind);
        throw err;
      } finally {
        setBusyIds((s) => new Set([...s].filter((x) => x !== id)));
      }
    },
    [api, token, onAuthError],
  );

  const quickAssign = useCallback(
    async (id) => {
      try {
        await updateStatus(id, 'assigned', { via: 'quick' });
        pushToast({ tone: 'ok', title: t('toastAssigned') });
      } catch (err) {
        setError(err.kind || 'server');
      }
    },
    [updateStatus, pushToast, t],
  );

  const logRouting = useCallback((id, unit) => addAudit({ reportId: id, from: null, to: null, unit, via: 'routing' }), []);

  const closeDrawer = useCallback(() => {
    const id = selectedId;
    setSelectedId(null);
    // Return keyboard focus to the row that opened the drawer, unless the user already moved focus
    // elsewhere before this frame (e.g. Esc then "/" for search): never steal it back.
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body && active.isConnected) return;
      document.querySelector(`[data-report-id="${id}"]`)?.focus();
    });
  }, [selectedId]);

  const counts = useMemo(() => (reports ? summarize(reports) : null), [reports]);
  const visible = useMemo(() => sortReports(filterReports(reports ?? [], filters), sort), [reports, filters, sort]);
  const selected = (reports ?? []).find((r) => r.id === selectedId) ?? null;

  // Keyboard: ↑/↓ move between reports, / focuses search, ? toggles help, Esc closes help.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && helpOpen) { setHelpOpen(false); return; }
      if (isTypingTarget(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === '?') { e.preventDefault(); setHelpOpen((o) => !o); return; }
      if (e.key === '/') { e.preventDefault(); document.getElementById('filter-search')?.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      if (visible.length === 0) return;
      e.preventDefault();
      const idx = visible.findIndex((r) => r.id === selectedId);
      const next = idx === -1 ? 0 : Math.min(visible.length - 1, Math.max(0, idx + (e.key === 'ArrowDown' ? 1 : -1)));
      const id = visible[next].id;
      select(id);
      document.querySelector(`[data-report-id="${id}"]`)?.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [visible, selectedId, select, helpOpen]);

  return (
    <main className="ops-main">
      {error && (
        <Banner tone="error" className="ops-error">
          {t(`err_${error}`)}
          <Button variant="secondary" size="sm" onClick={load}>{t('retry')}</Button>
        </Banner>
      )}
      {invalid > 0 && <Banner tone="warn">{t('invalidRecords')} {invalid}</Banner>}
      <SummaryCards counts={counts} filters={filters} onApply={setFilters} />
      <FilterBar value={filters} onChange={setFilters} resultCount={visible.length}>
        {!usingFixtures && <Campaigns token={token} />}
        <ShortcutsHelp open={helpOpen} onToggle={() => setHelpOpen((o) => !o)} />
      </FilterBar>
      <div className={`ops-workspace ${selected ? 'has-drawer' : ''}`}>
        <Card className="ops-panel ops-panel--list">
          <ReportList
            reports={visible}
            loading={reports === null}
            selectedId={selectedId}
            onSelect={select}
            onAssign={quickAssign}
            sort={sort}
            onSort={setSort}
            unseen={unseen}
            fresh={fresh}
            busyIds={busyIds}
            compact={Boolean(selected)}
            emptyMessage={reports && reports.length > 0 ? t('emptyFiltered') : t('empty')}
            emptyHint={reports && reports.length > 0 ? null : t('emptyHint')}
          />
        </Card>
        <Card className="ops-panel ops-panel--map">
          <MapView reports={visible} selectedId={selectedId} onSelect={select} loading={reports === null} />
        </Card>
        {selected && (
          <ReportDrawer
            report={selected}
            history={history[selected.id] ?? []}
            audit={audit.slice(0, AUDIT_SHOWN)}
            onClose={closeDrawer}
            onUpdateStatus={updateStatus}
            onLogRouting={logRouting}
          />
        )}
      </div>
      <Toasts toasts={toasts} onDismiss={dismissToast} onOpen={select} />
    </main>
  );
}
