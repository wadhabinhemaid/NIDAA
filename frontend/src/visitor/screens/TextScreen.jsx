import { useEffect, useRef, useState } from 'react';
import { Sparkles, Mic } from 'lucide-react';
import { NidaaOrb, PrimaryButton, GlassSurface, LoadingState, stagger } from '../../shared/ui/index.js';
import Shell, { StepProgress } from '../components/Shell.jsx';
import InlineError from './InlineError.jsx';
import { services } from '../services/index.js';
import { LIMITS } from '../services/contract.js';
import { useVisitor } from '../state/VisitorContext.jsx';

export default function TextScreen() {
  const { t, lang, go, draft, patchDraft } = useVisitor();
  const [text, setText] = useState(draft.text || '');
  const [phase, setPhase] = useState('input');
  const [error, setError] = useState(null);
  const ref = useRef(null); const ctrl = useRef(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); return () => ctrl.current?.abort(); }, []);

  const submit = async () => {
    if (!text.trim()) return;
    setPhase('analyzing'); setError(null);
    ctrl.current = new AbortController();
    try {
      const res = await services.analyzeAssistance({ text: text.trim(), language: lang, signal: ctrl.current.signal });
      patchDraft({ assistance: res, text: res.original_text || text.trim(), audio: null });
      go(draft.locationDecided ? 'review' : 'camera');
    } catch (e) {
      if (e.kind === 'cancelled') { setPhase('input'); return; }
      setError(e); setPhase('error');
    }
  };
  const quick = ['q1', 'q2', 'q3', 'q4'];

  return (
    <Shell showBack nav={false}>
      <section className="v-screen v-text" aria-labelledby="nd-main-heading">
        <div className="v-screen__head v-text__head nd-rise" style={stagger(0)}>
          <div>
            <StepProgress n={1} />
            <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{t('textTitle')}</h1>
            <p className="v-sub">{t('textSub')}</p>
          </div>
          <NidaaOrb state={phase === 'analyzing' ? 'processing' : phase === 'error' ? 'error' : 'idle'} size={76} label={phase === 'analyzing' ? t('stateProcessing') : t('stateIdle')} shared />
        </div>

        {phase === 'analyzing' && (
          <div className="v-stack v-center nd-rise">
            <LoadingState title={t('analyzing')} message={t('analyzingSub')} orbState={null} />
            <div className="nd-progress nd-progress--indeterminate" style={{ width: 200 }}><i /></div>
            <PrimaryButton variant="ghost" onClick={() => ctrl.current?.abort()}>{t('cancel')}</PrimaryButton>
          </div>
        )}
        {phase === 'error' && <InlineError error={error} onRetry={submit} extraActions={[{ label: t('edit'), variant: 'glass', onClick: () => setPhase('input') }]} />}
        {phase === 'input' && (
          <>
            <GlassSurface pad="md" variant="strong" className="v-composer nd-rise" style={stagger(1)}>
              <label htmlFor="req-text" className="nd-sr-only">{t('textTitle')}</label>
              <textarea id="req-text" ref={ref} className="v-composer__input" dir="auto" value={text} maxLength={LIMITS.maxTextChars}
                placeholder={t('textPlaceholder')} onChange={(e) => setText(e.target.value)} />
              <div className="v-composer__bar">
                <span className="nd-help nd-ltr">{t('chars', { n: text.length })}</span>
                <PrimaryButton variant="ghost" size="sm" icon={Mic} onClick={() => go('voice')}>{t('navSpeak')}</PrimaryButton>
              </div>
            </GlassSurface>
            <div className="nd-rise" style={stagger(2)}>
              <p className="nd-field__label" style={{ marginBottom: 8 }}>{t('quick')}</p>
              <div className="v-chips-scroll">
                {quick.map((q, i) => <button key={q} type="button" className="v-chip nd-rise" style={stagger(3 + i, 50)} onClick={() => setText(t(`${q}t`))}>{t(q)}</button>)}
              </div>
            </div>
            <div className="nd-rise" style={stagger(4)}>
              <PrimaryButton size="lg" block icon={Sparkles} onClick={submit} disabled={!text.trim()}>{t('analyze')}</PrimaryButton>
            </div>
          </>
        )}
      </section>
    </Shell>
  );
}
