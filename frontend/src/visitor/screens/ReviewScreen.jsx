import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { NidaaOrb, PrimaryButton, stagger } from '../../shared/ui/index.js';
import Shell, { StepProgress, DemoNote } from '../components/Shell.jsx';
import AssistanceReview from '../components/AssistanceReview.jsx';
import Directions from '../components/Directions.jsx';
import InlineError from './InlineError.jsx';
import { services } from '../services/index.js';
import { useVisitor } from '../state/VisitorContext.jsx';

export default function ReviewScreen() {
  const { t, lang, go, draft, patchDraft, setRecent } = useVisitor();
  const [phase, setPhase] = useState('review'); // review | sending | error
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [editError, setEditError] = useState(null);
  const ctrl = useRef(null);
  // Synchronous guard: two fast taps can both run before React re-renders the disabled button.
  const sending = useRef(false);
  useEffect(() => { if (!draft.assistance) go('voice', { replace: true }); }, [draft.assistance, go]);
  useEffect(() => () => ctrl.current?.abort(), []);
  if (!draft.assistance) return null;

  const saveEdit = async (text) => {
    setReanalyzing(true); setEditError(null);
    try { const res = await services.analyzeAssistance({ text, language: lang }); patchDraft({ assistance: res, text: res.original_text || text, audio: null }); setEditing(false); }
    catch (e) { setEditError(e); } finally { setReanalyzing(false); }
  };
  const submit = async () => {
    if (sending.current) return;
    sending.current = true;
    setPhase('sending'); setError(null);
    ctrl.current = new AbortController();
    try {
      // Same fields as the review. The backend reuses its own analysis of identical input (no
      // second AI call, same classification the visitor saw). Only device GPS goes into lat/lng.
      const report = await services.createReport({
        text: draft.audio ? undefined : (draft.assistance.original_text || draft.text), audio: draft.audio,
        language: lang, image: draft.image, demoPhotoId: draft.demoPhotoId,
        gps: draft.gps ? { lat: draft.gps.lat, lng: draft.gps.lng } : null,
        confirmedLocation: draft.confirmedLocation, signal: ctrl.current.signal,
      });
      patchDraft({ report });
      if (report.tracking_token) setRecent({ id: report.id, token: report.tracking_token, at: report.created_at });
      go('sent', { replace: true });
    } catch (e) {
      sending.current = false; // nothing was saved: the visitor may try again
      if (e.kind === 'cancelled') { setPhase('review'); return; }
      setError(e); setPhase('error');
    }
  };

  return (
    <Shell showBack nav={false}>
      {phase === 'sending' && (
        <div className="v-submit" role="status" aria-live="polite">
          <NidaaOrb state="submitting" size={200} label={t('stateSubmitting')} shared />
          <p className="v-submit__title">{t('sending')}</p>
          <p className="v-submit__sub">{t('sendingSub')}</p>
        </div>
      )}
      <section className="v-screen v-review" aria-labelledby="nd-main-heading">
        <div className="v-review__head nd-rise" style={stagger(0)}>
          {phase !== 'sending' && <NidaaOrb state={phase === 'error' ? 'error' : 'confirm'} size={64} label={t('stateConfirm')} shared />}
          <div>
            <StepProgress n={3} />
            <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{t('reviewTitle')}</h1>
            <p className="v-sub" style={{ marginTop: 4 }}>{t('reviewSub')}</p>
          </div>
        </div>
        {phase === 'error' && <InlineError error={error} context="submit" onRetry={submit} extraActions={[{ label: t('edit'), variant: 'glass', onClick: () => setPhase('review') }]} />}
        {phase !== 'error' && (
          <>
            <AssistanceReview assistance={draft.assistance} location={draft.confirmedLocation} imageUrl={draft.imageUrl}
              editing={editing} reanalyzing={reanalyzing} onEdit={() => setEditing(true)} onCancelEdit={() => { setEditing(false); setEditError(null); }}
              onSaveEdit={saveEdit} onAddLocation={() => go('camera')} />
            {!editing && draft.assistance.category === 'lost' && <Directions expanded={/روض[ةه]|raw[dz]a|ravza/i.test(draft.assistance.original_text)} />}
            {editError && <InlineError error={editError} onRetry={() => setEditError(null)} />}
            <div className="v-review__submit nd-rise" style={stagger(5)}>
              <PrimaryButton size="lg" block icon={Send} onClick={submit} disabled={editing || phase === 'sending'}>{t('confirmSubmit')}</PrimaryButton>
              <p className="v-proto" role="note">{t('prototypeNote')}</p>
              <DemoNote>{t('demoResponse')}</DemoNote>
            </div>
          </>
        )}
      </section>
    </Shell>
  );
}
