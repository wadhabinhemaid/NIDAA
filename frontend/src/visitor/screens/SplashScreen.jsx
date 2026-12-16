import { useEffect, useState } from 'react';
import { NidaaOrb, Logo, ArchFrame, reducedMotion } from '../../shared/ui/index.js';
import { useVisitor } from '../state/VisitorContext.jsx';

/** Cinematic intro (~2 s). Never blocks help: tap anywhere to continue. */
export default function SplashScreen() {
  const { go, hasChosenLang } = useVisitor();
  const [leaving, setLeaving] = useState(false);
  const next = () => { if (leaving) return; setLeaving(true); setTimeout(() => go(hasChosenLang ? 'choose' : 'language', { replace: true }), reducedMotion() ? 0 : 420); };
  useEffect(() => { const id = setTimeout(next, reducedMotion() ? 600 : 2200); return () => clearTimeout(id); }, []); // eslint-disable-line
  return (
    <button type="button" className="v-splash" data-leaving={leaving} onClick={next} aria-label="NIDAA — نداء">
      <div className="v-splash__beams" aria-hidden="true" />
      <div className="v-splash__inner">
        <ArchFrame className="v-splash__arch" lattice={false}>
          <div className="v-splash__orb"><NidaaOrb state="idle" size={176} label="" shared /></div>
        </ArchFrame>
        <Logo size={44} />
        <p className="v-splash__tag" lang="ar" dir="rtl">حين تعجز الكلمات، يتحدث المكان</p>
        <p className="v-splash__tag2" lang="en" dir="ltr">When words fail, places speak.</p>
      </div>
      <div className="v-splash__line" aria-hidden="true"><i /></div>
    </button>
  );
}
