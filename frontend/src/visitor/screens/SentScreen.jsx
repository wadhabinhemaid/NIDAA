import { useEffect, useState } from 'react';
import { Copy, Check, ListChecks, Home, Info, ShieldCheck } from 'lucide-react';
import { NidaaOrb, PrimaryButton, GlassSurface, stagger } from '../../shared/ui/index.js';
import Shell, { DemoNote } from '../components/Shell.jsx';
import { useVisitor } from '../state/VisitorContext.jsx';

export function CopyBtn({ value, t }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setOk(true); } catch {
      const ta = document.createElement('textarea'); ta.value = value; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); setOk(true); } catch { /* ignore */ } ta.remove();
    }
    setTimeout(() => setOk(false), 1800);
  };
  return <PrimaryButton variant="glass" size="sm" icon={ok ? Check : Copy} onClick={copy}>{ok ? t('copied') : t('copy')}</PrimaryButton>;
}

export default function SentScreen() {
  const { t, go, draft, resetDraft } = useVisitor();
  const r = draft.report;
  useEffect(() => { if (!r) go('track', { replace: true }); }, [r, go]);
  if (!r) return null;
  return (
    <Shell>
      <section className="v-screen v-sent" aria-labelledby="nd-main-heading">
        <div className="v-sent__orb"><NidaaOrb state="success" size={176} label={t('stateSuccess')} shared /></div>
        <div className="nd-rise" style={stagger(2)}>
          <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{t('sentTitle')}</h1>
          <p className="v-sub">{t('sentSub')}</p>
        </div>
        <GlassSurface pad="lg" variant="strong" className="v-code-card nd-rise" style={stagger(3)}>
          {r.tracking_token ? (
            <div className="v-stack" style={{ gap: 8 }}>
              <div className="v-row" style={{ justifyContent: 'space-between' }}><span className="v-eyebrow">{t('trackingCode')}</span><CopyBtn value={r.tracking_token} t={t} /></div>
              <code className="v-token nd-ltr">{r.tracking_token}</code>
              <p className="nd-help v-row" style={{ gap: 6 }}><ShieldCheck size={14} aria-hidden="true" />{t('savedOnDevice')}</p>
            </div>
          ) : <p className="v-banner v-banner--info"><Info size={18} aria-hidden="true" />{t('noTrackingCode')}</p>}
          <hr className="nd-divider" style={{ margin: 0 }} />
          <div className="v-stack" style={{ gap: 8 }}>
            <div className="v-row" style={{ justifyContent: 'space-between' }}><span className="v-eyebrow">{t('reference')}</span><CopyBtn value={r.id.slice(0, 8)} t={t} /></div>
            <code className="v-code__ref nd-ltr">{r.id.slice(0, 8)}</code>
          </div>
        </GlassSurface>
        <div className="v-actions nd-rise" style={{ ...stagger(4), width: '100%' }}>
          <PrimaryButton size="lg" icon={ListChecks} onClick={() => go('track')}>{t('trackThis')}</PrimaryButton>
          <PrimaryButton size="lg" variant="glass" icon={Home} onClick={() => { resetDraft(); go('home'); }}>{t('backHome')}</PrimaryButton>
        </div>
        <p className="v-proto nd-rise" style={stagger(5)} role="note"><Info size={16} aria-hidden="true" />{t('prototypeNote')}</p>
        <DemoNote>{t('demoSubmitted')}</DemoNote>
      </section>
    </Shell>
  );
}
