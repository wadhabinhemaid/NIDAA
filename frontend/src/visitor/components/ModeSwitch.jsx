import { UserRound, Building2 } from 'lucide-react';
import { useVisitor } from '../state/VisitorContext.jsx';
import { entrance } from '../i18n/entrance.js';

export default function ModeSwitch() {
  const { lang, go, route } = useVisitor();
  const text = entrance[lang];
  const current = route === 'business' ? 'business' : 'home';
  return <div className="v-mode-switch" role="group" aria-label={text[0]}>
    {[['home', text[1], UserRound], ['business', text[4], Building2]].map(([id,label,Icon]) =>
      <button key={id} type="button" aria-pressed={current === id} aria-controls="nd-main"
        onClick={() => { if (current !== id) go(id, {replace:true}); }}>
        <Icon size={20} aria-hidden="true" />{label}
      </button>)}
  </div>;
}
