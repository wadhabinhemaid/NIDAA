import { UserRound, Building2, ArrowRight } from 'lucide-react';
import Shell from '../components/Shell.jsx';
import { useVisitor } from '../state/VisitorContext.jsx';
import { entrance } from '../i18n/entrance.js';

export default function EntranceScreen(){
  const {lang,go,t}=useVisitor();
  const text=entrance[lang];
  return <Shell wide nav={false}>
    <section className="v-entry">
      <p className="v-eyebrow">{t('welcome')}</p>
      <h1 id="nd-main-heading" className="v-heading" tabIndex={-1}>{text[0]}</h1>
      <div className="v-entry-grid">
        {[[1,'home',UserRound],[4,'business',Building2]].map(([i,route,Icon])=>
          <button className="v-entry-card nd-rise" type="button" key={route} onClick={()=>go(route)}>
            <span><Icon size={30}/><ArrowRight className="nd-flip-rtl" size={24}/></span>
            <strong>{text[i]}</strong><b>{text[i+1]}</b><small>{text[i+2]}</small>
          </button>)}
      </div>
      <p className="v-foot">{t('prototypeFooter')}</p>
    </section>
  </Shell>;
}
