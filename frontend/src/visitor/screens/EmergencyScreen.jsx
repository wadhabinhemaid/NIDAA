import { Phone, ShieldAlert, MapPin, UserRound, BatteryCharging, ArrowRight } from 'lucide-react';
import { PrimaryButton, GlassSurface, stagger } from '../../shared/ui/index.js';
import Shell from '../components/Shell.jsx';
import { EMERGENCY_MESSAGE } from '../demo/content.js';
import { useVisitor } from '../state/VisitorContext.jsx';

/** Emergency guidance. Numbers are shown as text too, because tel: links fail in some viewers. */
export default function EmergencyScreen() {
  const { t, lang, go } = useVisitor();
  const lines = [
    { n: '911', title: t('em911'), sub: t('em911Sub'), primary: true },
    { n: '997', title: t('em997'), sub: t('em997Sub') },
  ];
  return (
    <Shell showBack>
      <section className="v-screen v-em" aria-labelledby="nd-main-heading">
        <div className="v-em__hero nd-rise" style={stagger(0)}>
          <span className="v-em__icon"><ShieldAlert size={30} aria-hidden="true" /></span>
          <p className="v-eyebrow">{t('emLead')}</p>
          <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{t('emTitle')}</h1>
          <p className="v-em__msg">{EMERGENCY_MESSAGE[lang] || t('emergencyCardSub')}</p>
        </div>
        <div className="v-em__lines">
          {lines.map((l, i) => (
            <a key={l.n} href={`tel:${l.n}`} className={`v-em__line nd-rise ${l.primary ? 'is-primary' : ''}`} style={stagger(1 + i)}>
              <span className="v-em__num nd-ltr">{l.n}</span>
              <span className="v-em__lbl"><strong>{l.title}</strong><span>{l.sub}</span></span>
              <span className="v-em__call"><Phone size={22} aria-hidden="true" /></span>
            </a>
          ))}
        </div>
        <p className="nd-help nd-rise" style={stagger(3)}>{t('emNote')} {t('emCallHint')}</p>
        <GlassSurface pad="lg" variant="strong" className="nd-rise" style={stagger(4)}>
          <p className="v-eyebrow" style={{ marginBottom: 12 }}>{t('emStepsTitle')}</p>
          <ol className="v-em__steps">
            {[[MapPin, 'emStep1'], [UserRound, 'emStep2'], [BatteryCharging, 'emStep3']].map(([I, k]) => (
              <li key={k}><span><I size={18} aria-hidden="true" /></span>{t(k)}</li>
            ))}
          </ol>
        </GlassSurface>
        <p className="v-proto nd-rise" style={stagger(5)} role="note">{t('emBody')}</p>
        <PrimaryButton variant="glass" size="lg" iconEnd={ArrowRight} onClick={() => go('voice')}>{t('emNonUrgent')}</PrimaryButton>
        <p className="nd-help" style={{ textAlign: 'center' }}>{t('emSource')}</p>
      </section>
    </Shell>
  );
}
