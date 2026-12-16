import { useEffect, useMemo, useRef, useState } from 'react';
import { useGeolocation } from '../hooks/useGeolocation.js';
import { isDemo } from '../services/index.js';
import { Check, MapPinned, RotateCcw, ArrowRight, Camera, ChevronDown } from 'lucide-react';
import { GlassSurface, PrimaryButton, NidaaOrb } from '../../shared/ui/index.js';
import Shell from '../components/Shell.jsx';
import LocationMap from '../components/LocationMap.jsx';
import Directions from '../components/Directions.jsx';
import { landmarkById, landmarkName } from '../demo/landmarks.js';
import { useVisitor } from '../state/VisitorContext.jsx';

const has = (o) => o && typeof o.lat === 'number' && typeof o.lng === 'number';

/**
 * LocationConfirmation — keeps three positions visually distinct: the recognized landmark
 * (approximate landmark coordinates), the visitor's GPS (device) and a point the visitor set.
 */
export default function LocationScreen() {
  const { t, lang, go, draft, patchDraft } = useVisitor();
  const loc = draft.location;
  const matched = loc?.status === 'matched' && has(loc);
  const { position, request, status } = useGeolocation();
  const requested = useRef(false);
  useEffect(() => {
    if (isDemo || requested.current) return;
    requested.current = true;
    request();
  }, [request]);
  const gps = position || draft.gps || (loc?.source === 'gps' && has(loc) ? { lat: loc.lat, lng: loc.lng } : null);
  const [picking, setPicking] = useState(false);
  const [manual, setManual] = useState(null);
  const [cand, setCand] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const nameOf = (id, fallback) => { const l = landmarkById(id); return l ? landmarkName(l, lang) : fallback; };
  const candidates = (loc?.candidates || []).filter((c) => c && c.landmark_id && c.landmark_id !== loc?.landmark_id);
  const landmark = cand || (matched ? { id: loc.landmark_id, lat: loc.lat, lng: loc.lng, name: nameOf(loc.landmark_id, loc.landmark_name) } : null);

  const markers = useMemo(() => {
    const m = [];
    if (landmark && has(landmark)) m.push({ id: 'lm', kind: cand ? 'candidate' : 'landmark', lat: landmark.lat, lng: landmark.lng, label: `${t('locMatched')}: ${landmark.name}` });
    if (gps) m.push({ id: 'gps', kind: 'gps', lat: gps.lat, lng: gps.lng, accuracy: gps.accuracy, label: t('locGps') });
    if (manual) m.push({ id: 'man', kind: 'manual', lat: manual.lat, lng: manual.lng, label: t('locManual') });
    return m;
  }, [landmark, gps, manual, cand, t]);

  const decide = (c) => {
    patchDraft({ gps: c?.kind === 'gps' ? gps : null, confirmedLocation: c, locationDecided: true });
    go(draft.assistance ? 'review' : 'voice');
  };
  const confirmGps = () => decide({ lat: gps.lat, lng: gps.lng, kind: 'gps', name: t('locGps') });
  const confirm = () => {
    if (manual) return decide({ ...manual, kind: 'manual', name: t('locManual') });
    if (landmark) return decide({ lat: landmark.lat, lng: landmark.lng, kind: cand ? 'candidate' : 'landmark', name: landmark.name });
    if (gps) return confirmGps();
    return decide(null);
  };
  const mode = picking ? 'picking' : manual ? 'manual' : landmark ? 'matched' : gps ? 'gps' : 'unknown';
  const srcKey = manual || cand ? 'source_manual' : mode === 'gps' ? 'source_gps' : `source_${loc?.source || 'none'}`;

  return (
    <Shell showBack wide nav={false} flush>
      <h1 id="nd-main-heading" tabIndex={-1} className="nd-sr-only">{t('locTitle')}</h1>
      <section className="v-screen v-loc" aria-label={t('locTitle')} data-collapsed={collapsed}>
        <div className="v-loc__map">
          <LocationMap markers={markers} picking={picking} lang={lang} label={t('locTitle')} note={`${t('schematicMap')} · ${t('schematicNote')}`}
            onPick={(p) => { setManual(p); setPicking(false); setCollapsed(false); }} />
          {picking && <div className="v-loc__picktip" role="status">{t('placePin')}</div>}
        </div>

        <GlassSurface pad="none" variant="strong" className="v-loc__sheet">
          <button type="button" className="v-loc__grab" onClick={() => setCollapsed((c) => !c)} aria-expanded={!collapsed} aria-label={t('locTitle')}>
            <span /><ChevronDown size={18} aria-hidden="true" />
          </button>
          <div className="v-stack">
            <div className="v-loc__head">
              {draft.imageUrl ? <img className="v-loc__thumb" src={draft.imageUrl} alt={t('photo')} /> : <NidaaOrb state={mode === 'unknown' ? 'error' : 'confirm'} size={60} label="" />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <p className="v-eyebrow">{mode === 'picking' ? t('correctLocation') : mode === 'manual' ? t('locManual') : mode === 'matched' ? t('locMatched') : mode === 'gps' ? t('locGps') : t('locTitle')}</p>
                <p className="v-loc__name">
                  {mode === 'picking' && t('placePin')}
                  {mode === 'manual' && <span className="nd-ltr">{manual.lat.toFixed(5)}, {manual.lng.toFixed(5)}</span>}
                  {mode === 'matched' && landmark.name}
                  {mode === 'gps' && t('gpsOnlyTitle')}
                  {mode === 'unknown' && t(status === 'locating' ? 'gpsLocating' : 'unknownTitle')}
                </p>
                <p className="v-loc__note">{mode === 'matched' ? t('locApprox') : mode === 'gps' ? t('gpsOnlyMsg') : mode === 'unknown' ? t('unknownMsg') : ''}</p>
              </div>
              <NidaaOrb className="v-loc__orb" state={mode === 'unknown' ? 'error' : 'confirm'} size={44} label={t('stateConfirm')} shared />
            </div>
            {!gps && !picking && !manual && ['denied', 'unavailable'].includes(status) && (
              <div role="status">
                <p className="nd-help">{t(status === 'denied' ? 'gpsDenied' : 'unknownMsg')}</p>
                <PrimaryButton size="sm" variant="glass" onClick={request}>{t('retry')}</PrimaryButton>
              </div>
            )}
            {mode !== 'unknown' && mode !== 'picking' && (
              <div className="v-row" style={{ justifyContent: 'space-between' }}>
                <span className="nd-pill">{t('locSourceLabel')}: {t(srcKey)}{draft.gps?.demo ? ' · Demo' : ''}</span>
                <div className="v-legend" aria-hidden="true">
                  {landmark && <span><i style={{ background: 'var(--nd-emerald-800)' }} />{t('locMatched')}</span>}
                  {gps && <span><i style={{ background: '#2f6fb0' }} />{t('locGps')}</span>}
                  {manual && <span><i style={{ background: 'var(--nd-gold-400)' }} />{t('locManual')}</span>}
                </div>
              </div>
            )}
            {mode === 'matched' && !cand && <p className="nd-help">{t('similarityNote')}</p>}
            {candidates.length > 0 && mode !== 'picking' && !manual && (
              <div className="v-stack" style={{ gap: 8 }}>
                <p className="nd-field__label">{t('otherCandidates')}</p>
                <div className="v-chips-scroll">
                  {candidates.map((c) => {
                    const on = cand?.id === c.landmark_id;
                    const nm = nameOf(c.landmark_id, c.landmark_name || c.name);
                    return <button key={c.landmark_id} type="button" className="v-chip" aria-pressed={on} onClick={() => setCand(on ? null : { id: c.landmark_id, name: nm, lat: c.lat, lng: c.lng })}>{nm}</button>;
                  })}
                </div>
              </div>
            )}
            {!picking && <Directions />}
            <div className="v-actions">
              {mode === 'picking' ? <PrimaryButton variant="glass" onClick={() => setPicking(false)}>{t('cancel')}</PrimaryButton>
                : mode === 'unknown' ? (
                  <>
                    <PrimaryButton icon={MapPinned} onClick={() => { setPicking(true); setCollapsed(true); }}>{t('placePin')}</PrimaryButton>
                    <PrimaryButton variant="glass" icon={Camera} onClick={() => go('camera')}>{t('retake')}</PrimaryButton>
                  </>
                ) : (
                  <>
                    <PrimaryButton size="lg" icon={Check} onClick={confirm}>{t('confirmLocation')}</PrimaryButton>
                    {gps && mode !== 'gps' && <PrimaryButton variant="glass" onClick={confirmGps}>{t('locGps')}</PrimaryButton>}
                    <PrimaryButton size="lg" variant="glass" icon={manual ? RotateCcw : MapPinned} onClick={() => { setManual(null); setPicking(true); setCollapsed(true); }}>{t('correctLocation')}</PrimaryButton>
                  </>
                )}
            </div>
            {mode !== 'picking' && <PrimaryButton variant="ghost" iconEnd={ArrowRight} onClick={() => decide(null)}>{t('continueNoLocation')}</PrimaryButton>}
          </div>
        </GlassSurface>
      </section>
    </Shell>
  );
}
