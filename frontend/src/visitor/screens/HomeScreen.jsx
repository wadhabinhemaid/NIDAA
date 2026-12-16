import { Mic, Camera, Keyboard, ListChecks, Siren, ChevronRight, ShieldCheck } from 'lucide-react';
import { NidaaOrb, PrimaryButton, ArchFrame, stagger } from '../../shared/ui/index.js';
import Shell from '../components/Shell.jsx';
import { useVisitor } from '../state/VisitorContext.jsx';
import Directions from '../components/Directions.jsx';
import groups from '../i18n/group.json';
import { entrance } from '../i18n/entrance.js';
import { Users } from 'lucide-react';

export default function HomeScreen() {
  const { t, go, resetDraft, recent, lang } = useVisitor();
  const start = (r) => { resetDraft(); go(r); };
  const tiles = [
    { id: 'text', icon: Keyboard, title: t('typeInstead'), hint: t('typeHint'), on: () => start('text') },
    { id: 'camera', icon: Camera, title: t('showPlace'), hint: t('showPlaceHint'), on: () => start('camera') },
    { id: 'track', icon: ListChecks, title: recent ? t('recentReport') : t('trackReport'), hint: t('trackHint'), on: () => go('track') },
  ];
  const orbSize = typeof window !== 'undefined' ? Math.round(Math.max(150, Math.min(250, Math.min(window.innerHeight * 0.22, window.innerWidth * 0.46)))) : 220;
  return (
    <Shell wide>
      <section className="v-home" aria-labelledby="nd-main-heading">
        <div className="v-home__hero nd-rise" style={stagger(0)}>
          <ArchFrame className="v-home__arch">
            <NidaaOrb state="idle" size={orbSize} label={t('tapOrb')} shared interactive onActivate={() => start('voice')} />
          </ArchFrame>
          <p className="v-home__orbhint" aria-hidden="true">{t('tapOrb')}</p>
        </div>
        <div className="v-home__content">
          <div className="v-row" style={{justifyContent:'space-between'}}>
            <p className="v-eyebrow nd-rise" style={stagger(1)}>{entrance[lang][1]} · {t('homeEyebrow')}</p>
            <button type="button" className="v-chip" onClick={()=>go('business')}>{entrance[lang][4]}</button>
          </div>
          <h1 id="nd-main-heading" tabIndex={-1} className="v-home__title nd-rise" style={stagger(2)}>{t('homeTitle')}</h1>
          <p className="v-home__sub nd-rise" style={stagger(3)}>{t('homeSub')}</p>
          <div className="nd-rise" style={stagger(4)}>
            <PrimaryButton size="lg" block icon={Mic} onClick={() => start('voice')}>{t('speak')}</PrimaryButton>
          </div>
          <PrimaryButton variant="glass" block icon={Users} onClick={() => go('group')}>{groups[lang].title}</PrimaryButton>
          <Directions />
          <div className="v-home__tiles">
            {tiles.map((x, i) => (
              <button key={x.id} type="button" className="v-tile nd-rise" style={stagger(5 + i)} onClick={x.on}>
                <span className="v-tile__icon"><x.icon size={22} aria-hidden="true" /></span>
                <span className="v-tile__title">{x.title}</span>
                <span className="v-tile__hint">{x.hint}</span>
              </button>
            ))}
          </div>
          <button type="button" className="v-emcard nd-rise" style={stagger(8)} onClick={() => go('emergency')}>
            <span className="v-emcard__icon"><Siren size={22} aria-hidden="true" /></span>
            <span className="v-emcard__text"><strong>{t('emergencyCard')}</strong><span>{t('emergencyCardSub')}</span></span>
            <ChevronRight size={20} className="nd-flip-rtl" aria-hidden="true" />
          </button>
          <ol className="v-how nd-rise" style={stagger(9)} aria-label={t('howTitle')}>
            {['how1', 'how2', 'how3', 'how4'].map((k, i) => <li key={k}><span className="nd-ltr">{i + 1}</span>{t(k)}</li>)}
          </ol>
          <p className="v-foot nd-rise" style={stagger(10)}><ShieldCheck size={14} aria-hidden="true" />{t('noAccount')} · {t('prototypeFooter')}</p>
        </div>
      </section>
    </Shell>
  );
}
