import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const finePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;

/**
 * Page transition. Uses the View Transitions API (shared-element morph of anything
 * with a view-transition-name, e.g. the orb) and falls back to CSS enter animations.
 * `direction` ('forward' | 'back') lets CSS slide the right way in LTR and RTL.
 */
export function transition(update, direction = 'forward') {
  document.documentElement.dataset.navDir = direction;
  if (!document.startViewTransition || reducedMotion()) { update(); return; }
  try { document.startViewTransition(() => flushSync(update)); } catch { update(); }
}

/** Magnetic hover: element drifts toward the pointer (desktop only). */
export function useMagnetic(strength = 0.22) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !finePointer() || reducedMotion()) return undefined;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) * strength;
      const y = (e.clientY - (r.top + r.height / 2)) * strength * 1.4;
      el.style.setProperty('--mx', `${x.toFixed(1)}px`);
      el.style.setProperty('--my', `${y.toFixed(1)}px`);
    };
    const leave = () => { el.style.setProperty('--mx', '0px'); el.style.setProperty('--my', '0px'); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }, [strength]);
  return ref;
}

/** Pointer + scroll parallax written to CSS vars --px / --py (-1..1) and --sy (scroll px) on <html>. */
export function useParallax() {
  useEffect(() => {
    if (reducedMotion()) return undefined;
    const root = document.documentElement;
    let raf = 0; let px = 0; let py = 0;
    const flush = () => { raf = 0; root.style.setProperty('--px', px.toFixed(3)); root.style.setProperty('--py', py.toFixed(3)); root.style.setProperty('--sy', `${window.scrollY}px`); };
    const queue = () => { if (!raf) raf = requestAnimationFrame(flush); };
    const move = (e) => { px = e.clientX / window.innerWidth * 2 - 1; py = e.clientY / window.innerHeight * 2 - 1; queue(); };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('scroll', queue, { passive: true });
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('scroll', queue); cancelAnimationFrame(raf); };
  }, []);
}

/** Style helper for staggered entrance: <div className="nd-rise" style={stagger(i)} /> */
export const stagger = (i, step = 60) => ({ '--i': i, animationDelay: `${i * step}ms` });
