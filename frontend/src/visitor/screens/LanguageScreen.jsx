import { ArrowRight } from 'lucide-react';
import { LanguageSelector, NidaaOrb, PrimaryButton, Logo, Atmosphere, stagger } from '../../shared/ui/index.js';
import { useVisitor } from '../state/VisitorContext.jsx';

export default function LanguageScreen() {
  const { t, lang, setLang, go, hasChosenLang } = useVisitor();
  return (
    <div className="v-app">
      <Atmosphere />
      <main className="v-main v-lang" id="nd-main">
        <div className="v-lang__hero">
          <div className="nd-rise" style={stagger(0)}><Logo size={34} /></div>
          <div className="nd-rise" style={stagger(1)}><NidaaOrb state="idle" size={128} label="" shared /></div>
          <div className="v-lang__welcome nd-rise" style={stagger(2)} aria-hidden={!hasChosenLang ? 'true' : undefined}>
            {hasChosenLang ? <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{t('welcome')}</h1> : (
              <>
                <p lang="ar" dir="rtl">أهلاً بك في المدينة المنورة</p>
                <p lang="en">Welcome to Madinah</p>
                <p lang="tr">Medine’ye hoş geldiniz</p>
              </>
            )}
          </div>
          {!hasChosenLang && <h1 id="nd-main-heading" tabIndex={-1} className="nd-sr-only">Choose your language · اختر لغتك · Dilinizi seçin</h1>}
          <p className="v-sub nd-rise" style={stagger(3)}>{hasChosenLang ? t('welcomeSub') : 'اختر لغتك · Choose your language · Dilinizi seçin'}</p>
        </div>
        <div className="nd-rise" style={stagger(4)}><LanguageSelector value={hasChosenLang ? lang : null} onChange={setLang} label={t('langTitle')} /></div>
        <div className="nd-rise" style={stagger(5)}><PrimaryButton size="lg" block iconEnd={ArrowRight} disabled={!hasChosenLang} onClick={() => go('choose')}>{t('langContinue')}</PrimaryButton></div>
      </main>
    </div>
  );
}
