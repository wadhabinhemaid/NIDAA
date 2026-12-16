import { useState } from 'react';
import { Globe } from 'lucide-react';
import { Logo, LanguageSelector, Sheet, Atmosphere } from '../../shared/ui/index.js';
import { LANGUAGES } from '../../shared/ui/LanguageSelector.jsx';
import { useVisitor } from '../state/VisitorContext.jsx';

export default function OwnerShell({children}) {
  const {lang,setLang,t}=useVisitor();
  const [open,setOpen]=useState(false);
  return <div className="v-app">
    <Atmosphere/>
    <header className="v-header">
      <div className="v-header__start"><Logo size={34} showWord/>
        <strong>{lang==='ar'?'أعمال':'Business'}</strong>
      </div>
      <button className="v-lang-btn" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
        <Globe size={18}/>{LANGUAGES.find(l=>l.code===lang)?.native}
      </button>
    </header>
    <main id="nd-main" className="v-main v-main--nonav">{children}</main>
    <Sheet open={open} onClose={()=>setOpen(false)} labelledBy="lang-title">
      <div className="v-stack"><h2 id="lang-title">{t('langTitle')}</h2>
        <LanguageSelector value={lang} onChange={l=>{setLang(l);setOpen(false);}} label={t('langTitle')}/>
      </div>
    </Sheet>
  </div>;
}
