import { MicOff, CameraOff, LocateOff, HelpCircle, Inbox, RotateCcw, Keyboard, ImageUp, MapPinned, ArrowRight } from 'lucide-react';
import { GlassSurface, ErrorState, LoadingState, NidaaOrb, stagger } from '../../shared/ui/index.js';
import Shell from '../components/Shell.jsx';
import { errorCopy } from '../state/errorCopy.js';
import { useVisitor } from '../state/VisitorContext.jsx';

/** Demo-only gallery of every loading, error and permission state, rendered with the real components. */
export default function StatesScreen() {
  const { t } = useVisitor();
  const noop = () => {};
  const err = (kind, context) => { const c = errorCopy({ kind }, t, context); return <ErrorState icon={c.icon} tone={c.tone} title={c.title} message={c.msg} actions={[{ label: t('retry'), icon: RotateCcw, onClick: noop }]} />; };
  const items = [
    ['st_loading', <LoadingState key="l" title={t('analyzing')} message={t('analyzingSub')} size={120} />],
    ['stateSubmitting', <div key="s" className="nd-state"><NidaaOrb state="submitting" size={120} label={t('stateSubmitting')} /><p className="nd-state__title">{t('sending')}</p></div>],
    ['stateScanning', <div key="sc" className="nd-state"><NidaaOrb state="scanning" size={120} label={t('stateScanning')} /><p className="nd-state__title">{t('scanning')}</p></div>],
    ['aiTitle', err('unavailable')],
    ['netTitle', err('network')],
    ['timeoutTitle', err('timeout')],
    ['micDeniedTitle', <ErrorState key="m" icon={MicOff} title={t('micDeniedTitle')} message={t('micDeniedMsg')} actions={[{ label: t('typeInstead'), icon: Keyboard, onClick: noop }]} />],
    ['camDeniedTitle', <ErrorState key="c" icon={CameraOff} title={t('camDeniedTitle')} message={t('camDeniedMsg')} actions={[{ label: t('upload'), icon: ImageUp, onClick: noop, variant: 'gold' }]} />],
    ['gpsTitle', <ErrorState key="g" icon={LocateOff} title={t('gpsDenied')} actions={[{ label: t('skipPhoto'), iconEnd: ArrowRight, onClick: noop, variant: 'glass' }]} />],
    ['unknownTitle', <ErrorState key="u" icon={HelpCircle} tone="neutral" title={t('unknownTitle')} message={t('unknownMsg')} actions={[{ label: t('placePin'), icon: MapPinned, onClick: noop }]} />],
    ['invalidTitle', err('not_found')],
    ['submitFailTitle', err('server', 'submit')],
    ['st_empty', <ErrorState key="e" icon={Inbox} tone="neutral" title={t('noReports')} message={t('noReportsSub')} />],
    ['stateError', <div key="er" className="nd-state"><NidaaOrb state="error" size={120} label={t('stateError')} /><p className="nd-state__title">{t('stateError')}</p></div>],
  ];
  return (
    <Shell showBack wide>
      <section className="v-screen v-states" aria-labelledby="nd-main-heading">
        <div className="v-screen__head nd-rise">
          <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{t('statesGallery')}</h1>
          <p className="v-sub">{t('statesSub')}</p>
        </div>
        <GlassSurface pad="md" variant="strong" className="v-orbstates nd-rise">
          <p className="v-eyebrow">NidaaOrb</p>
          <div className="v-orbstates__row">
            {[['idle', 'stateIdle'], ['listening', 'stateListening'], ['processing', 'stateProcessing'], ['scanning', 'stateScanning'], ['confirm', 'stateConfirm'], ['submitting', 'stateSubmitting'], ['success', 'stateSuccess'], ['error', 'stateError']].map(([st, k]) => (
              <figure key={st} className="v-orbstates__item">
                <NidaaOrb state={st} size={84} simulated={st === 'listening'} label={t(k)} />
                <figcaption><strong className="nd-ltr">{st}</strong><span>{t(k)}</span></figcaption>
              </figure>
            ))}
          </div>
        </GlassSurface>
        <div className="v-states__grid">
          {items.map(([k, node], i) => (
            <GlassSurface key={k} pad="md" variant="strong" className="v-states__item nd-rise" style={stagger(i, 40)}>
              <p className="v-eyebrow">{t(k)}</p>{node}
            </GlassSurface>
          ))}
        </div>
      </section>
    </Shell>
  );
}
