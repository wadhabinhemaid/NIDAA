import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, RefreshCw, Trash2, Inbox, PlayCircle } from 'lucide-react';
import { GlassSurface, PrimaryButton, LoadingState, ErrorState, stagger } from '../../shared/ui/index.js';
import Shell, { DemoNote } from '../components/Shell.jsx';
import ReportTimeline from '../components/ReportTimeline.jsx';
import InlineError from './InlineError.jsx';
import { CATEGORY_META } from '../components/categoryMeta.js';
import { services, isDemo } from '../services/index.js';
import { useVisitor } from '../state/VisitorContext.jsx';

const POLL_MS = 20000;

export default function TrackScreen() {
  const { t, lang, recent, setRecent } = useVisitor();
  const [id, setId] = useState(recent?.id?.slice(0, 8) || '');
  const [token, setToken] = useState(recent?.token || '');
  const [report, setReport] = useState(null);
  const [checkedAt, setCheckedAt] = useState(null);
  const [phase, setPhase] = useState('form');
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const creds = useRef(null);

  const fetchReport = useCallback(async (c, { silent } = {}) => {
    if (!silent) { setPhase('loading'); setError(null); } else setRefreshing(true);
    try { const r = await services.getReport({ id: c.id, token: c.token }); setReport(r); setCheckedAt(new Date()); setPhase('result'); }
    catch (e) { if (!silent) { setError(e); setPhase('error'); } }
    finally { setRefreshing(false); }
  }, []);
  const submit = (e) => { e?.preventDefault(); if (!id.trim() || !token.trim()) return; creds.current = { id: id.trim(), token: token.trim() }; fetchReport(creds.current); };
  useEffect(() => { if (recent?.id && recent?.token) { creds.current = { id: recent.id, token: recent.token }; fetchReport(creds.current); } }, []); // eslint-disable-line
  useEffect(() => {
    if (phase !== 'result' || report?.status === 'resolved') return undefined;
    const iv = setInterval(() => creds.current && fetchReport(creds.current, { silent: true }), POLL_MS);
    return () => clearInterval(iv);
  }, [phase, report?.status, fetchReport]);
  const advance = async () => { const r = await services.demoAdvance?.(report.id); if (r) { setReport(r); setCheckedAt(new Date()); } };

  const fmt = (d) => new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(d);
  const cat = report?.assistance?.category;
  const CatIcon = (CATEGORY_META[cat] || CATEGORY_META.other).icon;

  return (
    <Shell showBack>
      <section className="v-screen v-track" aria-labelledby="nd-main-heading">
        <div className="v-screen__head nd-rise" style={stagger(0)}>
          <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{t('trackTitle')}</h1>
          <p className="v-sub">{t('trackSub')}</p>
        </div>
        {(phase === 'form' || phase === 'error') && (
          <>
            {!recent && phase === 'form' && (
              <GlassSurface pad="md" className="nd-rise" style={stagger(1)}>
                <ErrorState icon={Inbox} tone="neutral" title={t('noReports')} message={t('noReportsSub')} />
              </GlassSurface>
            )}
            <GlassSurface as="form" pad="lg" variant="strong" className="v-stack nd-rise" style={stagger(2)} onSubmit={submit} noValidate>
              <div className="nd-field">
                <label className="nd-field__label" htmlFor="tr-id">{t('refLabel')}</label>
                <input id="tr-id" className="nd-input nd-ltr" value={id} onChange={(e) => setId(e.target.value)} autoComplete="off" spellCheck="false" aria-invalid={phase === 'error' && ['not_found', 'auth'].includes(error?.kind)} />
              </div>
              <div className="nd-field">
                <label className="nd-field__label" htmlFor="tr-code">{t('codeLabel')}</label>
                <input id="tr-code" className="nd-input nd-ltr" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" spellCheck="false" aria-describedby="tr-help" aria-invalid={phase === 'error' && ['not_found', 'auth'].includes(error?.kind)} />
                <p id="tr-help" className="nd-help">{t('codeHelp')}</p>
              </div>
              <PrimaryButton type="submit" size="lg" block icon={Search} disabled={!id.trim() || !token.trim()}>{t('findReport')}</PrimaryButton>
            </GlassSurface>
          </>
        )}
        {phase === 'error' && <InlineError error={error} onRetry={['not_found', 'auth'].includes(error?.kind) ? null : submit} />}
        {phase === 'loading' && <LoadingState title={t('finding')} size={110} />}
        {phase === 'result' && report && (
          <>
            <GlassSurface pad="lg" variant="strong" className="nd-rise" style={stagger(1)}>
              <div className="v-row" style={{ justifyContent: 'space-between', marginBottom: 'var(--nd-s-5)' }}>
                <div style={{ minWidth: 0 }}>
                  <p className="v-eyebrow">{t('reference')}</p>
                  <p className="nd-ltr v-track__id">{report.id.slice(0, 8)}</p>
                </div>
                {cat && <span className="nd-pill"><CatIcon size={14} aria-hidden="true" />{CATEGORY_META[cat] ? t(`cat_${cat}`) : cat}</span>}
              </div>
              <ReportTimeline status={report.status} history={report.history} />
            </GlassSurface>
            <div className="v-row" style={{ justifyContent: 'space-between' }}>
              <span className="nd-help" aria-live="polite">{t('lastChecked')}: <span className="nd-ltr">{checkedAt && fmt(checkedAt)}</span></span>
              <PrimaryButton variant="glass" size="sm" icon={RefreshCw} loading={refreshing} onClick={() => fetchReport(creds.current, { silent: true })}>{t('refresh')}</PrimaryButton>
            </div>
            {isDemo && report.status !== 'resolved' && (
              <div className="v-stack" style={{ gap: 6 }}>
                <PrimaryButton variant="gold" icon={PlayCircle} onClick={advance}>{t('demoAdvance')}</PrimaryButton>
                <DemoNote>{t('demoAdvanceNote')}</DemoNote>
              </div>
            )}
            <div className="v-row">
              <PrimaryButton variant="ghost" size="sm" onClick={() => { setPhase('form'); setReport(null); }}>{t('trackReport')}</PrimaryButton>
              {recent && <PrimaryButton variant="ghost" size="sm" icon={Trash2} onClick={() => { setRecent(null); setId(''); setToken(''); setPhase('form'); setReport(null); }}>{t('forget')}</PrimaryButton>}
            </div>
            <p className="v-proto" role="note">{t('prototypeNote')}</p>
          </>
        )}
      </section>
    </Shell>
  );
}
