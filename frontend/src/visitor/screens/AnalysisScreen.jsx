import { useEffect, useRef, useState } from 'react';
import { MapPinned, Camera, ArrowRight, Landmark, HelpCircle } from 'lucide-react';
import { NidaaOrb, PrimaryButton, GlassSurface, stagger } from '../../shared/ui/index.js';
import Shell, { StepProgress, DemoNote } from '../components/Shell.jsx';
import InlineError from './InlineError.jsx';
import { services, isDemo } from '../services/index.js';
import { landmarkById, landmarkName } from '../demo/landmarks.js';
import { useVisitor } from '../state/VisitorContext.jsx';

/** Visual landmark analysis — spatial scan over the visitor's photo, then a calm reveal. */
export default function AnalysisScreen() {
  const { t, lang, go, draft, patchDraft } = useVisitor();
  const [phase, setPhase] = useState('scanning'); // scanning | result | error
  const [error, setError] = useState(null);
  const [res, setRes] = useState(null);
  const ctrl = useRef(null);

  const run = async () => {
    setPhase('scanning'); setError(null);
    ctrl.current = new AbortController();
    try {
      const loc = await services.analyzeLocation({ image: draft.image, gps: draft.gps, demoPhotoId: draft.demoPhotoId, signal: ctrl.current.signal });
      setRes(loc); patchDraft({ location: loc }); setPhase('result');
    } catch (e) {
      if (e.kind === 'cancelled') { go('camera'); return; }
      setError(e); setPhase('error');
    }
  };
  useEffect(() => { if (!draft.image) { go('camera', { replace: true }); return undefined; } run(); return () => ctrl.current?.abort(); }, []); // eslint-disable-line

  const matched = res?.status === 'matched';
  const lm = matched ? landmarkById(res.landmark_id) : null;
  const name = matched ? (lm ? landmarkName(lm, lang) : res.landmark_name || res.landmark_id) : null;

  return (
    <Shell showBack nav={false}>
      <section className="v-screen v-analysis" aria-labelledby="nd-main-heading">
        <div className="v-screen__head nd-rise" style={stagger(0)}>
          <StepProgress n={2} />
          <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{t('analysisTitle')}</h1>
        </div>
        <div className="v-scan nd-rise" style={stagger(1)} data-phase={phase} data-matched={matched}>
          {draft.imageUrl && <img src={draft.imageUrl} alt={t('photo')} />}
          <div className="v-scan__grid" aria-hidden="true" />
          <div className="v-scan__sweep" aria-hidden="true" />
          <div className="v-scan__frame" aria-hidden="true"><i /><i /><i /><i /></div>
          <div className="v-scan__orb">
            <NidaaOrb state={phase === 'scanning' ? 'scanning' : phase === 'error' ? 'error' : matched ? 'confirm' : 'idle'} size={96} shared
              label={phase === 'scanning' ? t('stateScanning') : phase === 'error' ? t('stateError') : matched ? t('analysisFound') : t('analysisNone')} />
          </div>
          {phase === 'scanning' && (
            <div className="v-scan__status" role="status" aria-live="polite">
              <p className="v-scan__title">{t('scanning')}</p><p>{t('scanningSub')}</p>
              <div className="nd-progress nd-progress--indeterminate"><i /></div>
            </div>
          )}
        </div>

        {phase === 'scanning' && <PrimaryButton variant="ghost" onClick={() => ctrl.current?.abort()}>{t('cancel')}</PrimaryButton>}
        {phase === 'error' && <InlineError error={error} onRetry={run} extraActions={[{ label: t('retake'), icon: Camera, variant: 'glass', onClick: () => go('camera') }]} />}
        {phase === 'result' && (
          <GlassSurface pad="lg" variant="strong" className="v-reveal">
            <div className="v-reveal__head">
              <span className={`v-reveal__icon ${matched ? '' : 'is-none'}`}>{matched ? <Landmark size={24} aria-hidden="true" /> : <HelpCircle size={24} aria-hidden="true" />}</span>
              <div>
                <p className="v-eyebrow">{matched ? t('analysisFound') : t('analysisNone')}</p>
                <p className="v-reveal__name">{matched ? name : t('analysisNoneSub')}</p>
                {matched && <p className="nd-help">{t('similarityNote')}</p>}
              </div>
            </div>
            {!matched && isDemo && !draft.demoPhotoId && <DemoNote>{t('analysisOwnPhoto')}</DemoNote>}
            <div className="v-actions">
              <PrimaryButton size="lg" icon={MapPinned} onClick={() => go('location')}>{t('confirmOnMap')}</PrimaryButton>
              <PrimaryButton size="lg" variant="glass" icon={Camera} onClick={() => go('camera')}>{t('retake')}</PrimaryButton>
            </div>
            {!matched && <PrimaryButton variant="ghost" iconEnd={ArrowRight} onClick={() => { patchDraft({ confirmedLocation: null, locationDecided: true }); go(draft.assistance ? 'review' : 'voice'); }}>{t('continueNoLocation')}</PrimaryButton>}
          </GlassSurface>
        )}
      </section>
    </Shell>
  );
}
