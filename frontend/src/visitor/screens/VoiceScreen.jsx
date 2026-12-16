import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, RotateCcw, Sparkles, Keyboard, FlaskConical } from 'lucide-react';
import { NidaaOrb, PrimaryButton, GlassSurface, ErrorState, LoadingState, stagger } from '../../shared/ui/index.js';
import Shell, { StepProgress, DemoNote } from '../components/Shell.jsx';
import LiveWave from '../components/LiveWave.jsx';
import InlineError from './InlineError.jsx';
import { services, isDemo } from '../services/index.js';
import { useRecorder } from '../hooks/useRecorder.js';
import { toWav } from '../lib/wav.js';
import { setDemo } from '../demo/settings.js';
import { DEMO_TRANSCRIPTS } from '../demo/content.js';
import { useDemo } from '../state/useDemo.js';
import { useVisitor } from '../state/VisitorContext.jsx';

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** VoiceInterface — real microphone (WAV to the backend) or a clearly labelled simulation in demo mode. */
export default function VoiceScreen() {
  const { t, lang, go, draft, patchDraft } = useVisitor();
  const demo = useDemo();
  const simulated = isDemo && demo.mic === 'simulated';
  const forcedDenied = isDemo && demo.mic === 'denied';
  const rec = useRecorder();
  const [sim, setSim] = useState({ status: 'idle', secs: 0 });
  const [transcript, setTranscript] = useState('');
  const [phase, setPhase] = useState('input'); // input | preparing | analyzing | error
  const [error, setError] = useState(null);
  const ctrl = useRef(null); const simT = useRef(null);
  useEffect(() => () => { clearInterval(simT.current); ctrl.current?.abort(); }, []);

  const status = forcedDenied ? 'denied' : simulated ? sim.status : rec.status;
  const recording = status === 'recording';
  const secs = simulated ? sim.secs : rec.duration;

  const start = () => {
    if (simulated) {
      setSim({ status: 'recording', secs: 0 }); const t0 = Date.now();
      simT.current = setInterval(() => setSim((s) => ({ ...s, secs: (Date.now() - t0) / 1000 })), 200);
    } else rec.start();
  };
  const stop = () => {
    if (simulated) { clearInterval(simT.current); setSim((s) => ({ ...s, status: 'recorded' })); setTranscript(DEMO_TRANSCRIPTS[lang]); }
    else rec.stop();
  };
  const reset = () => { if (simulated) { setSim({ status: 'idle', secs: 0 }); setTranscript(''); } else rec.reset(); };

  const analyze = async () => {
    setError(null);
    ctrl.current = new AbortController();
    try {
      let payload;
      if (simulated) payload = { text: transcript.trim() };
      else { setPhase('preparing'); payload = { audio: await toWav(rec.blob) }; }
      setPhase('analyzing');
      const res = await services.analyzeAssistance({ ...payload, language: lang, signal: ctrl.current.signal });
      patchDraft({ assistance: res, text: res.original_text, audio: payload.audio || null });
      go(draft.locationDecided ? 'review' : 'camera');
    } catch (e) {
      if (e.kind === 'cancelled') { setPhase('input'); return; }
      setError(e.kind ? e : { kind: 'input', code: 'AUDIO_DECODE' }); setPhase('error');
    }
  };

  const orbState = phase === 'analyzing' || phase === 'preparing' ? 'processing' : phase === 'error' || status === 'denied' || status === 'tooShort' ? 'error' : recording ? 'listening' : status === 'recorded' ? 'confirm' : 'idle';
  const label = { idle: t('tapToSpeak'), requesting: t('tapToSpeak'), recording: t('listening'), recorded: t('recorded'), tooShort: t('voiceTooShort'), error: t('micUnsupported'), denied: t('micDeniedTitle'), unsupported: t('micUnsupported') }[status];
  const canAnalyze = simulated ? status === 'recorded' && transcript.trim() : status === 'recorded' && rec.blob;

  return (
    <Shell showBack nav={false}>
      <section className="v-screen v-voice" aria-labelledby="nd-main-heading">
        <div className="v-screen__head nd-rise" style={stagger(0)}>
          <StepProgress n={1} />
          <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{t('voiceTitle')}</h1>
          <p className="v-sub">{t('voiceSub')}</p>
        </div>

        <div className="v-voice__stage nd-rise" style={stagger(1)}>
          <NidaaOrb state={orbState} size={212} analyser={rec.analyser} simulated={simulated} shared
            label={phase === 'analyzing' ? t('stateProcessing') : label}
            interactive={phase === 'input' && status !== 'denied' && status !== 'recorded'} onActivate={recording ? stop : start} />
          {simulated && phase === 'input' && <span className="v-simchip"><FlaskConical size={13} aria-hidden="true" />{t('simulatedMic')}</span>}
        </div>

        {(phase === 'analyzing' || phase === 'preparing') && (
          <div className="v-stack v-center nd-rise">
            <LoadingState title={phase === 'preparing' ? t('preparingAudio') : t('analyzing')} message={t('analyzingSub')} orbState={null} />
            <div className="nd-progress nd-progress--indeterminate" style={{ width: 200 }}><i /></div>
            <PrimaryButton variant="ghost" onClick={() => ctrl.current?.abort()}>{t('cancel')}</PrimaryButton>
          </div>
        )}
        {phase === 'error' && <InlineError error={error} onRetry={analyze} extraActions={[{ label: t('typeInstead'), variant: 'glass', icon: Keyboard, onClick: () => go('text') }]} />}

        {phase === 'input' && (status === 'denied' || status === 'unsupported' || status === 'error') && (
          <GlassSurface pad="md" variant="strong" className="nd-rise">
            <ErrorState icon={MicOff} title={status === 'denied' ? t('micDeniedTitle') : t('micUnsupported')} message={status === 'denied' ? t('micDeniedMsg') : null}
              actions={[{ label: t('typeInstead'), icon: Keyboard, onClick: () => go('text') }, ...((status === 'denied' && !forcedDenied) || status === 'error' ? [{ label: t('retry'), icon: RotateCcw, onClick: () => { rec.reset(); rec.start(); } }] : [])]} />
          </GlassSurface>
        )}

        {phase === 'input' && status !== 'denied' && status !== 'unsupported' && (
          <div className="v-voice__controls">
            <p className="v-voice__status" aria-live="polite">{label}</p>
            <LiveWave active={recording} analyser={rec.analyser} simulated={simulated} />
            <div className="v-voice__timer nd-ltr">{fmt(secs)}</div>
            {status !== 'recorded' ? (
              <button type="button" className="v-rec-btn" data-recording={recording} onClick={recording ? stop : start}
                aria-label={recording ? t('stopRecording') : t('startRecording')} aria-pressed={recording} disabled={status === 'requesting'}>
                {recording ? <span className="v-rec-btn__square" /> : <Mic size={32} strokeWidth={2} />}
              </button>
            ) : (
              <GlassSurface pad="md" variant="strong" className="v-transcript nd-rise">
                {simulated ? (
                  <div className="nd-field">
                    <label htmlFor="v-tr" className="nd-field__label">{t('demoTranscript')}</label>
                    <textarea id="v-tr" className="nd-textarea" dir="auto" value={transcript} onChange={(e) => setTranscript(e.target.value)} />
                  </div>
                ) : (
                  // eslint-disable-next-line jsx-a11y/media-has-caption
                  <audio controls src={rec.blob ? URL.createObjectURL(rec.blob) : undefined} style={{ width: '100%' }} />
                )}
                <PrimaryButton variant="ghost" size="sm" icon={RotateCcw} onClick={reset}>{t('recordAgain')}</PrimaryButton>
              </GlassSurface>
            )}
            {status === 'recorded' && <PrimaryButton size="lg" block icon={Sparkles} onClick={analyze} disabled={!canAnalyze}>{t('analyze')}</PrimaryButton>}
            <div className="v-row v-center" style={{ justifyContent: 'center' }}>
              <PrimaryButton variant="ghost" size="sm" icon={Keyboard} onClick={() => go('text')}>{t('orType')}</PrimaryButton>
              {simulated && <PrimaryButton variant="ghost" size="sm" icon={Mic} onClick={() => setDemo({ mic: 'device' })}>{t('useRealMic')}</PrimaryButton>}
            </div>
            {simulated && <DemoNote>{t('simulatedMicNote')}</DemoNote>}
          </div>
        )}
      </section>
    </Shell>
  );
}
