import { useEffect, useRef, useState } from 'react';
import './NidaaOrb.css';

const BARS = 64;
const C = 76;          // svg center (viewBox 0 0 152 152; orb radius = 50)
const R0 = 56;
const PARTICLES = 12;
const CONVERGE = 9;

/**
 * NidaaOrb — living glass sculpture that mirrors application state.
 *
 * @param state     idle | listening | processing | scanning | confirm | submitting | success | error
 * @param size      diameter in px
 * @param analyser  AnalyserNode for real microphone amplitude (listening)
 * @param simulated when true and listening, drives a synthetic amplitude (label it in the UI!)
 * @param label     accessible text — the visual state is never the only signal
 * @param shared    gives the orb a view-transition-name so it morphs between screens
 * @param interactive  pointer tilt + tap response; onActivate fires on tap/Enter
 */
export default function NidaaOrb({ state = 'idle', size = 240, analyser, simulated = false, label, shared = false, interactive = false, onActivate, className = '' }) {
  const rootRef = useRef(null);
  const linesRef = useRef([]);
  const [tap, setTap] = useState(0);

  // Amplitude → waveform + scale
  useEffect(() => {
    const root = rootRef.current;
    if (state !== 'listening' || (!analyser && !simulated)) {
      root?.style.setProperty('--level', '0');
      linesRef.current.forEach((l, i) => l && setLine(l, 0, i));
      return undefined;
    }
    const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    let raf; let smooth = 0; const t0 = performance.now();
    const tick = (now) => {
      const t = (now - t0) / 1000;
      let sum = 0;
      if (data) analyser.getByteFrequencyData(data);
      const usable = data ? Math.floor(data.length * 0.6) : 0;
      // simulated "speech": syllable envelope × noise
      const env = simulated ? Math.max(0, Math.sin(t * 5.3) * 0.5 + Math.sin(t * 2.1) * 0.35 + 0.25) : 0;
      for (let i = 0; i < BARS; i++) {
        const k = i < BARS / 2 ? i : BARS - 1 - i;
        const v = data
          ? data[Math.floor((k / (BARS / 2)) * usable)] / 255
          : env * (0.35 + 0.65 * Math.abs(Math.sin(k * 0.55 + t * 9 + Math.sin(t * 3 + k))));
        sum += v;
        const l = linesRef.current[i];
        if (l) setLine(l, v, i);
      }
      smooth = smooth * 0.8 + (sum / BARS) * 0.2;
      root?.style.setProperty('--level', smooth.toFixed(3));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state, analyser, simulated]);

  // Pointer tilt (fine pointers only; reduced motion disables via CSS)
  useEffect(() => {
    if (!interactive) return undefined;
    const el = rootRef.current;
    if (!el || !window.matchMedia?.('(pointer: fine)').matches) return undefined;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width * 1.5)));
      const y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height * 1.5)));
      el.style.setProperty('--tx', x.toFixed(3));
      el.style.setProperty('--ty', y.toFixed(3));
    };
    const leave = () => { el.style.setProperty('--tx', '0'); el.style.setProperty('--ty', '0'); };
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', leave);
    return () => { window.removeEventListener('pointermove', move); document.removeEventListener('pointerleave', leave); };
  }, [interactive]);

  const activate = () => { setTap((n) => n + 1); onActivate?.(); };
  const interactiveProps = interactive
    ? { role: 'button', tabIndex: 0, onClick: activate, onKeyDown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), activate()) }
    : { role: 'img' };

  return (
    <div
      ref={rootRef}
      className={`nd-orb ${interactive ? 'nd-orb--interactive' : ''} ${className}`}
      data-state={state}
      style={{ '--size': `${size}px`, viewTransitionName: shared ? 'nidaa-orb' : undefined }}
      aria-label={label}
      {...interactiveProps}
    >
      <div className="nd-orb__shadow" />
      <div className="nd-orb__caustic" />
      <div className="nd-orb__float">
        <div className="nd-orb__halo" />
        <div className="nd-orb__ripples" aria-hidden="true"><span /><span /><span /></div>
        <div className="nd-orb__ring" aria-hidden="true" />
        <svg className="nd-orb__progress" viewBox="0 0 104 104" aria-hidden="true"><circle cx="52" cy="52" r="50" /></svg>
        <div className="nd-orb__body" aria-hidden="true">
          <div className="nd-orb__flow">
            <div className="nd-orb__blob nd-orb__blob--a" />
            <div className="nd-orb__blob nd-orb__blob--b" />
            <div className="nd-orb__blob nd-orb__blob--c" />
          </div>
          <div className="nd-orb__conic" />
          <div className="nd-orb__scan" />
          <div className="nd-orb__rim" />
          <div className="nd-orb__glass" />
        </div>
        <div className="nd-orb__burst" aria-hidden="true" />
        <svg className="nd-orb__svg" viewBox="0 0 152 152" aria-hidden="true">
          <g className="nd-orb__wave">
            {Array.from({ length: BARS }, (_, i) => (
              <line key={i} ref={(el) => (linesRef.current[i] = el)} {...lineAttrs(i, 0)} />
            ))}
          </g>
          <g className="nd-orb__particles">
            {Array.from({ length: PARTICLES }, (_, i) => {
              const a = (i / PARTICLES) * Math.PI * 2;
              const r = 58 + (i % 3) * 4.5;
              return <circle key={i} cx={C + Math.cos(a) * r} cy={C + Math.sin(a) * r} r={i % 2 ? 1.1 : 1.8} />;
            })}
          </g>
          <g className="nd-orb__converge">
            {Array.from({ length: CONVERGE }, (_, i) => {
              const a = (i / CONVERGE) * Math.PI * 2;
              return <circle key={i} cx={C} cy={C} r="1.6" style={{ '--dx': `${Math.cos(a) * 70}px`, '--dy': `${Math.sin(a) * 70}px` }} />;
            })}
          </g>
        </svg>
        {state === 'success' && (
          <svg className="nd-orb__check" viewBox="0 0 100 100" aria-hidden="true"><path d="M20 52 L41 72 L80 30" pathLength="100" /></svg>
        )}
        <div key={tap} className={`nd-orb__tap ${tap ? 'is-on' : ''}`} aria-hidden="true" />
      </div>
    </div>
  );
}

function lineAttrs(i, v) {
  const a = (i / BARS) * Math.PI * 2 - Math.PI / 2;
  const len = 2 + v * 15;
  return { x1: C + Math.cos(a) * R0, y1: C + Math.sin(a) * R0, x2: C + Math.cos(a) * (R0 + len), y2: C + Math.sin(a) * (R0 + len) };
}
function setLine(el, v, i) {
  const p = lineAttrs(i, v);
  el.setAttribute('x2', p.x2); el.setAttribute('y2', p.y2);
}
