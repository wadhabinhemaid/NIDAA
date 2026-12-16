import { useCallback, useEffect, useRef, useState } from 'react';
import { LIMITS } from '../services/contract.js';

const pickMime = () => {
  if (typeof MediaRecorder === 'undefined') return null;
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
};

/**
 * Microphone recorder with live analyser for the orb.
 * status: idle | requesting | recording | recorded | denied | unsupported | error
 */
export function useRecorder() {
  const [status, setStatus] = useState(() =>
    typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined' ? 'idle' : 'unsupported');
  const [blob, setBlob] = useState(null);
  const [duration, setDuration] = useState(0);
  const [analyser, setAnalyser] = useState(null);
  const rec = useRef(null);
  const stream = useRef(null);
  const ctx = useRef(null);
  const timer = useRef(null);
  const started = useRef(0);

  const cleanup = useCallback(() => {
    clearInterval(timer.current);
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    ctx.current?.close?.().catch(() => {});
    ctx.current = null;
    setAnalyser(null);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const stop = useCallback(() => {
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (status === 'unsupported') return;
    setStatus('requesting');
    setBlob(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      stream.current = s;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        const ac = new AC();
        const src = ac.createMediaStreamSource(s);
        const an = ac.createAnalyser();
        an.fftSize = 256;
        an.smoothingTimeConstant = 0.75;
        src.connect(an);
        ctx.current = ac;
        setAnalyser(an);
      }
      const mime = pickMime();
      const mr = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      const chunks = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        const b = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        const secs = (Date.now() - started.current) / 1000;
        cleanup();
        setDuration(secs);
        if (secs < 0.8 || b.size < 800) { setBlob(null); setStatus('tooShort'); return; }
        setBlob(b);
        setStatus('recorded');
      };
      rec.current = mr;
      started.current = Date.now();
      setDuration(0);
      mr.start(250);
      setStatus('recording');
      timer.current = setInterval(() => {
        const secs = (Date.now() - started.current) / 1000;
        setDuration(secs);
        if (secs >= LIMITS.maxAudioSeconds) mr.stop();
      }, 200);
    } catch (e) {
      cleanup();
      // NotSupportedError: no usable capture (insecure origin, locked-down or headless browser). It is the
      // same situation for the visitor as "no microphone": offer typing, not a misleading server error.
      setStatus(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'denied'
        : e?.name === 'NotFoundError' || e?.name === 'NotSupportedError' ? 'unsupported' : 'error');
    }
  }, [status, cleanup]);

  const reset = useCallback(() => { cleanup(); setBlob(null); setDuration(0); setStatus((s) => (s === 'unsupported' ? s : 'idle')); }, [cleanup]);

  return { status, start, stop, reset, blob, duration, analyser };
}
