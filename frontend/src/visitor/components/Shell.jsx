import ModeSwitch from './ModeSwitch.jsx';
import { useEffect, useState } from 'react';
import { ArrowLeft, Home, Mic, Camera, ListChecks, Siren, Globe, FlaskConical } from 'lucide-react';
import { Logo, LanguageSelector, FloatingNavigation, Sheet, Atmosphere, StarLattice } from '../../shared/ui/index.js';
import { LANGUAGES } from '../../shared/ui/LanguageSelector.jsx';
import { useVisitor } from '../state/VisitorContext.jsx';
import { isDemo } from '../services/index.js';
import DemoControls from './DemoControls.jsx';

const JOURNEY = [
  { key: 'how1', routes: ['voice', 'text'] },
  { key: 'how2', routes: ['camera', 'analysis'] },
  { key: 'how3', routes: ['location', 'review'] },
  { key: 'how4', routes: ['sent', 'track'] },
];

export default function Shell({ children, showBack, wide, nav = true, flush = false }) {
  const { t, lang, setLang, route, go } = useVisitor();
  const separate = ['home', 'choose', 'business'].includes(route);
  const start = 'home';
  const [langOpen, setLangOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const cur = JOURNEY.findIndex((j) => j.routes.includes(route));
  const navCurrent = { home: 'home', voice: 'speak', text: 'speak', review: 'speak', camera: 'camera', analysis: 'camera', location: 'camera', sent: 'track', track: 'track', emergency: 'emergency' }[route];
  const langMeta = LANGUAGES.find((l) => l.code === lang);
  const portal = [
    { id: 'home', label: t('navHome'), r: 'home' },
    { id: 'speak', label: t('navSpeak'), r: 'voice' },
    { id: 'camera', label: t('navCamera'), r: 'camera' },
    { id: 'track', label: t('navTrack'), r: 'track' },
  ];

  return (
    <div className="v-app">
      <Atmosphere />
      <a href="#nd-main" className="nd-sr-only">Skip to content</a>
      <header className="v-header" data-scrolled={scrolled}>
        <div className="v-header__start">
          {showBack && (
            <button type="button" className="v-iconbtn" onClick={() => go(start)} aria-label={t('back')}>
              <ArrowLeft size={22} className="nd-flip-rtl" aria-hidden="true" />
            </button>
          )}
          <button type="button" className="v-header__logo" onClick={() => go(start)} aria-label={t('navHome')}>
            <Logo size={30} showWord={!showBack} />
          </button>
          {!separate && <nav className="v-portal" aria-label="NIDAA">
            {portal.map((p) => (
              <button key={p.id} type="button" className="v-portal__link" aria-current={navCurrent === p.id ? 'page' : undefined} onClick={() => go(p.r)}>{p.label}</button>
            ))}
          </nav>}
        </div>
        {isDemo && (
          <button type="button" className="v-demo-badge" onClick={() => setDemoOpen(true)} aria-haspopup="dialog" title={t('demoBadgeLong')}>
            <FlaskConical size={14} aria-hidden="true" /><span>{t('demoBadge')}</span>
          </button>
        )}
        <div className="v-header__end">
          <button type="button" className="v-lang-btn" onClick={() => setLangOpen(true)} aria-haspopup="dialog" aria-label={`${t('language')}: ${langMeta.native}`}>
            <Globe size={18} aria-hidden="true" /><span>{langMeta.short}</span>
          </button>
          <button type="button" className="v-emergency-btn" onClick={() => go('emergency')} aria-current={route === 'emergency' ? 'page' : undefined}>
            <Siren size={18} aria-hidden="true" /><span>{t('emergency')}</span>
          </button>
        </div>
      </header>

      {separate && <ModeSwitch />}
      <div className="v-body">
        {!separate && <aside className="v-rail" aria-label={t('howTitle')}>
          <div className="v-rail__panel">
            <StarLattice className="v-rail__lattice" size={46} stroke="#A8E6D0" opacity={0.12} />
            <Logo size={40} />
            <div>
              <p className="v-rail__tag">{t('brandTagline')}</p>
              <p className="v-rail__tag-alt" lang={lang === 'ar' ? 'en' : 'ar'} dir={lang === 'ar' ? 'ltr' : 'rtl'}>{lang === 'ar' ? 'When words fail, places speak.' : 'حين تعجز الكلمات، يتحدث المكان'}</p>
            </div>
            <ol className="v-journey">
              {JOURNEY.map((j, i) => (
                <li key={j.key} data-state={i === cur ? 'current' : i < cur ? 'done' : 'todo'} aria-current={i === cur ? 'step' : undefined}>
                  <span className="v-journey__n">{i + 1}</span><span>{t(j.key)}</span>
                </li>
              ))}
            </ol>
            <button type="button" className="v-rail__em" onClick={() => go('emergency')}>
              <Siren size={20} aria-hidden="true" />
              <span><strong>{t('emergencyCard')}</strong><br /><span className="nd-ltr">911 · 997</span></span>
            </button>
            <p className="v-rail__foot">{t('prototypeFooter')}</p>
          </div>
        </aside>}
        <main id="nd-main" className={['v-main', wide && 'v-main--wide', !nav && 'v-main--nonav', flush && 'v-main--flush'].filter(Boolean).join(' ')}>{children}</main>
      </div>

      {nav && (
        <FloatingNavigation label="NIDAA" current={navCurrent}
          items={[
            { id: 'home', label: t('navHome'), icon: Home, onSelect: () => go('home') },
            { id: 'speak', label: t('navSpeak'), icon: Mic, onSelect: () => go('voice') },
            { id: 'camera', label: t('navCamera'), icon: Camera, onSelect: () => go('camera') },
            { id: 'track', label: t('navTrack'), icon: ListChecks, onSelect: () => go('track') },
          ]} />
      )}

      <Sheet open={langOpen} onClose={() => setLangOpen(false)} labelledBy="lang-title">
        <div className="v-stack">
          <h2 id="lang-title" className="v-sheet-title">{t('langTitle')}</h2>
          <LanguageSelector value={lang} onChange={(l) => { setLang(l); setLangOpen(false); }} label={t('langTitle')} />
        </div>
      </Sheet>
      {isDemo && <DemoControls open={demoOpen} onClose={() => setDemoOpen(false)} />}
    </div>
  );
}

export function StepProgress({ n }) {
  const { t } = useVisitor();
  return (
    <div className="v-step" aria-label={t('stepOf', { n })}>
      <div className="nd-progress" style={{ '--p': n / 3, width: 96 }}><i /></div>
      <span>{t('stepOf', { n })}</span>
    </div>
  );
}

export function DemoNote({ children }) {
  if (!isDemo) return null;
  return <p className="v-demo-note"><FlaskConical size={14} aria-hidden="true" />{children}</p>;
}
