import { useState } from 'react';
import { useRecorder } from '../hooks/useRecorder.js';
import { toWav } from '../lib/wav.js';
import { services } from '../services/index.js';

const CATEGORY = { lost: 'تائه', mobility: 'تنقّل', medical: 'طبي', security: 'أمني', other: 'أخرى' };
const PRIORITY = { normal: 'عادي', high: 'مرتفع', urgent: 'عاجل' };

/**
 * Voice request for a campaign member: speak in any language → the NIDAA language engine (M01) transcribes,
 * translates to Arabic and classifies → the member reviews it and sends it to the campaign as a report
 * (urgent requests as SOS). Nothing is sent to the campaign without the member's tap.
 */
export default function VoiceRequest({ tr, lang, busy, act }) {
  const rec = useRecorder();
  const [phase, setPhase] = useState('idle'); // idle | analyzing | ready | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function analyze() {
    if (!rec.blob) return;
    setPhase('analyzing');
    setError('');
    try {
      const audio = await toWav(rec.blob);
      const r = await services.analyzeAssistance({ audio, language: lang === 'fil' ? 'tl' : (lang || 'ar') });
      setResult(r);
      setPhase('ready');
    } catch (e) {
      // The engine's own message is written for the visitor (e.g. "record again… call 997"); show it when present.
      setError(e?.message && e.message.length < 600 ? e.message
        : tr('تعذّر فهم الطلب الآن. حاول مرة أخرى أو اكتب رسالة لإدارة الحملة.', 'Could not understand the request right now. Try again or write to your organizer.'));
      setPhase('error');
    }
  }

  function send() {
    const urgent = result.priority === 'urgent';
    const body = (`🎙 ${result.original_text}\n↳ ${result.arabic_text}\n[${CATEGORY[result.category] || result.category} · ${PRIORITY[result.priority] || result.priority}]`).slice(0, 500);
    act('participant/send', { kind: urgent ? 'sos' : 'report', body });
    setPhase('idle');
    setResult(null);
    rec.reset();
  }

  const recording = rec.status === 'recording';
  return <details>
    <summary>🎙 {tr('اطلب المساعدة بصوتك', 'Ask for help by voice')}</summary>
    <small>{tr('تحدّث بلغتك؛ نداء يكتب طلبك ويترجمه للعربية ويحدد نوعه، ثم تراجعه قبل إرساله لإدارة الحملة.',
      'Speak in your language; NIDAA writes, translates and classifies your request, and you review it before sending it to your organizer.')}</small>
    {(rec.status === 'denied' || rec.status === 'unsupported' || rec.status === 'error') &&
      <p role="alert">{tr('الميكروفون غير متاح. استخدم «الرسائل والبلاغات» لكتابة طلبك.', 'Microphone unavailable. Use “Chat and reports” to type your request.')}</p>}
    <div className="ng-grid">
      {!recording && <button type="button" className="ng-secondary" disabled={busy || phase === 'analyzing'}
        onClick={() => { setResult(null); setError(''); setPhase('idle'); rec.reset(); rec.start(); }}>
        🎙 {rec.blob ? tr('إعادة التسجيل', 'Record again') : tr('ابدأ التسجيل', 'Start recording')}</button>}
      {recording && <button type="button" className="hub-sos" onClick={rec.stop}>
        ⏹ {tr('إيقاف', 'Stop')} · {Math.round(rec.duration)}s</button>}
      {rec.blob && !recording && phase !== 'ready' && <button type="button" disabled={busy || phase === 'analyzing'} onClick={analyze}>
        {phase === 'analyzing' ? tr('جارٍ الفهم…', 'Understanding…') : tr('افهم طلبي', 'Understand my request')}</button>}
    </div>
    {rec.status === 'tooShort' && <p role="status">{tr('التسجيل قصير جدًا، تحدّث لثانيتين على الأقل.', 'Too short — speak for at least two seconds.')}</p>}
    {phase === 'error' && <p role="alert" style={{ whiteSpace: 'pre-wrap' }}>{error}</p>}
    {phase === 'ready' && result && <div className="ng-panel" aria-live="polite">
      <p><strong>{tr('قلت:', 'You said:')}</strong> {result.original_text}</p>
      <p><strong>{tr('الترجمة العربية للحملة:', 'Arabic for your organizer:')}</strong> {result.arabic_text}</p>
      <p><strong>{tr('النوع:', 'Type:')}</strong> {CATEGORY[result.category] || result.category} · {PRIORITY[result.priority] || result.priority}</p>
      <p style={{ whiteSpace: 'pre-wrap' }}>{result.reply}</p>
      <button type="button" disabled={busy} className={result.priority === 'urgent' ? 'hub-sos' : undefined} onClick={send}>
        {result.priority === 'urgent' ? tr('إرسال كاستغاثة لإدارة الحملة', 'Send as SOS to organizer') : tr('إرسال لإدارة الحملة', 'Send to organizer')}</button>
      <small>{tr('يصل لإدارة الحملة فقط، ولا يتصل بالطوارئ. في الخطر اتصل بـ 997 أو 911.', 'Organizer only; not emergency services. In danger call 997 or 911.')}</small>
    </div>}
  </details>;
}
