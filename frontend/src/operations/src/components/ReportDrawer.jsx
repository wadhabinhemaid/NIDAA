import { useEffect, useRef, useState } from 'react';
import { Banner, Button, Chip, Field } from '../ui/index.jsx';
import { useT, languageName } from '../i18n.js';
import { isolate } from '../lib/bidi.js';
import { REPORT_STATUSES, formatRiyadh, formatUtc, isArabicLanguage, mapPlacement } from '../lib/reports.js';
import { buildHandoffLines, buildHandoffSummary, unitKeyForRoute } from '../lib/handoff.js';

const shortTime = (iso) => formatUtc(iso).slice(11, 19);

/** Arrow that points the way the text reads: → in English, ← in Arabic. */
const arrowFor = (lang) => (lang === 'ar' ? '←' : '→');

function SimChip() {
  const { t } = useT();
  return <Chip tone="sim" className="ops-sim-chip">{t('simulationTag')}</Chip>;
}

function Section({ title, children, tag }) {
  return (
    <section className="ops-drawer__section">
      <h3>
        {title} {tag}
      </h3>
      {children}
    </section>
  );
}

function StatusControl({ report, onUpdateStatus }) {
  const { t } = useT();
  const [next, setNext] = useState(report.status);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);

  // Follow server-side changes (from this PATCH, routing, or a refresh).
  useEffect(() => setNext(report.status), [report.status]);

  async function apply() {
    setSaving(true);
    setResult(null);
    try {
      await onUpdateStatus(report.id, next, { via: 'status' });
      setResult({ ok: true });
      setConfirming(false);
    } catch (err) {
      setResult({ error: err.kind || 'server' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="ops-status-control">
      <div className="ops-row-inline">
        <Field label={t('changeStatusTo')} id="status-select">
          <select
            id="status-select"
            className="nd-input"
            value={next}
            disabled={saving}
            onChange={(e) => { setNext(e.target.value); setConfirming(false); setResult(null); }}
          >
            {REPORT_STATUSES.map((s) => <option key={s} value={s}>{t(`st_${s}`)}</option>)}
          </select>
        </Field>
        <Button onClick={() => setConfirming(true)} disabled={saving || confirming || next === report.status}>
          {t('applyStatus')}
        </Button>
      </div>
      {confirming && (
        <div className="ops-confirm" role="group" aria-label={t('confirm')}>
          <p>{t('confirmStatus', { from: t(`st_${report.status}`), to: t(`st_${next}`) })}</p>
          <div className="ops-row-inline">
            <Button onClick={apply} disabled={saving}>{saving ? t('saving') : t('confirm')}</Button>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={saving}>{t('cancel')}</Button>
          </div>
        </div>
      )}
      {result?.ok && <Banner tone="success">{t('saved')}</Banner>}
      {result?.error && <Banner tone="error">{t(`err_${result.error}`)}</Banner>}
    </div>
  );
}

function Timeline({ report, history }) {
  const { t, lang } = useT();
  const current = REPORT_STATUSES.indexOf(report.status);
  return (
    <>
      <ol className="ops-stepper" aria-label={t('timeline')}>
        {REPORT_STATUSES.map((s, i) => (
          <li key={s} className={`ops-stepper__step ${i < current ? 'is-done' : ''} ${i === current ? 'is-current' : ''}`} aria-current={i === current ? 'step' : undefined}>
            <span className="ops-stepper__dot" aria-hidden="true" />
            <span>{t(`st_${s}`)}</span>
          </li>
        ))}
      </ol>
      <ul className="ops-timeline" data-testid="timeline">
        <li><time dir="ltr">{formatUtc(report.created_at)}</time> — {t('tlCreated')} <Chip tone="new">{t('st_new')}</Chip></li>
        {history.map((h, i) => (
          <li key={i}>
            <time dir="ltr">{formatUtc(h.at)}</time> — <Chip tone={h.from}>{t(`st_${h.from}`)}</Chip> {arrowFor(lang)} <Chip tone={h.to}>{t(`st_${h.to}`)}</Chip>{' '}
            <span className="ops-muted">({h.by === 'you' ? t('tlByYou') : t('tlObserved')})</span>
          </li>
        ))}
      </ul>
      <p className="ops-muted ops-small">{t('timelineNote')}</p>
    </>
  );
}

function RoutingPanel({ report, onUpdateStatus, onLogRouting }) {
  const { t, lang } = useT();
  const [prepared, setPrepared] = useState(false);
  const [copyState, setCopyState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const boxRef = useRef(null);
  const lines = prepared ? buildHandoffLines(report, t, lang) : null;
  const summary = prepared ? buildHandoffSummary(report, t, lang) : '';
  const unit = t(unitKeyForRoute(report.assistance.route));
  const willAssign = report.status === 'new';

  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      setCopyState('copied');
    } catch {
      const sel = window.getSelection?.();
      if (sel && boxRef.current) { const range = document.createRange(); range.selectNodeContents(boxRef.current); sel.removeAllRanges(); sel.addRange(range); }
      setCopyState('failed');
    }
  }

  async function confirmRouting() {
    setBusy(true);
    setResult(null);
    try {
      if (willAssign) await onUpdateStatus(report.id, 'assigned', { via: 'routing', unit });
      else onLogRouting(report.id, unit);
      setResult({ ok: true });
    } catch (err) {
      setResult({ error: err.kind || 'server' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ops-routing" data-testid="routing-panel">
      <p className="ops-routing__intro">{t('routingIntro')}</p>
      <div className="ops-routing__unit">
        <span className="ops-muted">{t('suggestedUnit')}</span>
        <strong data-testid="suggested-unit">{unit}</strong>
      </div>
      {!prepared ? (
        <Button variant="secondary" onClick={() => setPrepared(true)}>
          <SimChip /> {t('prepareHandoff')}
        </Button>
      ) : (
        <>
          <div className="ops-handoff-wrap">
            <div
              ref={boxRef}
              className="ops-handoff"
              role="region"
              aria-label={t('handoffTitle')}
              tabIndex={0}
              data-testid="handoff-summary"
              data-copy-text={summary}
            >
              {lines.map((l, i) => (
                <div key={i} dir="auto" className="ops-handoff__line" data-testid="handoff-line">
                  <span className="ops-handoff__label">{l.label}</span>: <span data-testid="handoff-value">{isolate(l.value)}</span>
                </div>
              ))}
            </div>
            <Button variant="secondary" size="sm" className="ops-handoff__copy" onClick={copy}>
              <span aria-hidden="true">⧉</span> {copyState === 'copied' ? t('copied') : t('copy')}
            </Button>
          </div>
          {copyState === 'failed' && <span className="ops-muted ops-small">{t('copyFailed')}</span>}
          <Button onClick={confirmRouting} disabled={busy}>
            <SimChip /> {willAssign ? t('confirmRouting') : t('confirmRoutingKeep')}
          </Button>
        </>
      )}
      {result?.ok && <Banner tone="warn" data-testid="routing-done">{t('routingDone')}</Banner>}
      {result?.error && <Banner tone="error">{t(`err_${result.error}`)}</Banner>}
    </div>
  );
}

function AuditLog({ entries }) {
  const { t, lang } = useT();
  if (entries.length === 0) return <p className="ops-muted">{t('auditEmpty')}</p>;
  return (
    <ul className="ops-audit" data-testid="audit-log">
      {entries.map((e) => (
        <li key={e.seq}>
          <time dir="ltr" className="ops-mono">{shortTime(e.at)}</time>{' '}
          <span className="ops-mono" dir="ltr">#{e.reportId.slice(0, 8)}</span>{' '}
          {e.unit ? (
            <>
              <SimChip /> {t('auditHandoff')} {e.unit}
              {e.to && <> · {t(`st_${e.from}`)} {arrowFor(lang)} {t(`st_${e.to}`)}</>}
            </>
          ) : e.via === 'quick' ? (
            <>{t('auditQuick')}: {t(`st_${e.from}`)} {arrowFor(lang)} {t(`st_${e.to}`)}</>
          ) : (
            <>{t('auditStatus')}: {t(`st_${e.from}`)} {arrowFor(lang)} {t(`st_${e.to}`)}</>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ReportDrawer({ report, history, audit, onClose, onUpdateStatus, onLogRouting }) {
  const { t, lang } = useT();
  const closeRef = useRef(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, [report.id]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const a = report.assistance;
  const loc = report.location;
  const placement = mapPlacement(report);
  const arabicOriginal = isArabicLanguage(a.language);

  return (
    <aside className="ops-drawer" role="dialog" aria-modal="false" aria-labelledby="drawer-title" data-testid="report-drawer">
      <header className="ops-drawer__head">
        <div>
          <h2 id="drawer-title">{t('detailTitle')}</h2>
          <div className="ops-muted ops-small ops-mono" dir="ltr">{report.id}</div>
        </div>
        <button ref={closeRef} type="button" className="ops-icon-btn" onClick={onClose} aria-label={t('close')}>×</button>
      </header>

      <div className="ops-drawer__body">
        <div className="ops-chips-row">
          <Chip tone={a.priority} dot>{t(`pri_${a.priority}`)}</Chip>
          <Chip tone={report.status}>{t(`st_${report.status}`)}</Chip>
          <Chip tone="normal">{t(`cat_${a.category}`)}</Chip>
          {a.needs_review && <Chip tone="warn" data-testid="needs-review-chip">⚑ {t('needsReview')}</Chip>}
        </div>

        <Section title={`${t('originalText')} · ${isolate(languageName(a.language, lang, t))}`}>
          <blockquote className="ops-quote" dir="auto" data-testid="original-text">{a.original_text}</blockquote>
        </Section>
        {!arabicOriginal && (
          <Section title={t('arabicText')}>
            <blockquote className="ops-quote" dir="rtl" lang="ar" data-testid="arabic-text">{a.arabic_text || '—'}</blockquote>
          </Section>
        )}
        <Section title={t('reply')}>
          <p dir="auto" data-testid="reply">{a.reply || '—'}</p>
        </Section>

        <dl className="ops-facts">
          <div>
            <dt>{t('needsReview')}</dt>
            <dd data-testid="needs-review">{isolate(a.needs_review ? t('reviewYes') : t('no'))}</dd>
          </div>
          <div>
            <dt>{t('created')} ({t('utc')})</dt>
            <dd dir="ltr" className="ops-mono" data-testid="created-utc">{isolate(formatUtc(report.created_at))}</dd>
          </div>
          <div>
            <dt>{t('created')} ({t('riyadh')})</dt>
            <dd data-testid="created-riyadh">{isolate(formatRiyadh(report.created_at, lang))}</dd>
          </div>
          <div className="ops-facts__wide">
            <dt>{t('location')}</dt>
            <dd data-testid="location-detail">
              {placement === 'landmark' && (
                <>
                  <Chip tone="warn">{t('approxBadge')}</Chip> <span data-testid="landmark-name">{isolate(loc.landmark_name)}</span>{' '}
                  <span className="ops-mono">{isolate(`(${loc.lat}, ${loc.lng})`)}</span>
                  <div className="ops-muted ops-small">{t('approximate')}</div>
                </>
              )}
              {placement === 'gps' && (
                <>
                  <Chip tone="info">{t('gpsShort')}</Chip> <span className="ops-mono">{isolate(`(${loc.lat}, ${loc.lng})`)}</span>
                  <div className="ops-muted ops-small">{t('gpsLabel')}</div>
                </>
              )}
              {placement === null && t('unknownLocation')}
              {loc.similarity !== null && (
                <div className="ops-muted ops-small">{t('similarity')}: <span data-testid="similarity-value">{isolate(loc.similarity)}</span></div>
              )}
            </dd>
          </div>
        </dl>

        <Section title={t('statusSection')}>
          <StatusControl key={report.id} report={report} onUpdateStatus={onUpdateStatus} />
        </Section>
        <Section title={t('timeline')}>
          <Timeline report={report} history={history} />
        </Section>
        <Section title={t('routingSection')} tag={<SimChip />}>
          <RoutingPanel key={report.id} report={report} onUpdateStatus={onUpdateStatus} onLogRouting={onLogRouting} />
        </Section>
        <Section title={t('auditLog')}>
          <AuditLog entries={audit} />
        </Section>
      </div>
    </aside>
  );
}
