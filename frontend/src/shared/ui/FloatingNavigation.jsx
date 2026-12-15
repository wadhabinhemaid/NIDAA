import { useLayoutEffect, useRef, useState } from 'react';

/** Floating glass tab bar with a spring-animated indicator. items: [{ id, label, icon, onSelect }] */
export default function FloatingNavigation({ items, current, label = 'Main' }) {
  const ref = useRef(null);
  const [ind, setInd] = useState(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current?.querySelector(`[data-id="${current}"]`);
      if (!el) { setInd(null); return; }
      setInd({ x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [current, items.length]);
  return (
    <nav className="nd-fnav" aria-label={label} ref={ref}>
      {ind && <span className="nd-fnav__ind" aria-hidden="true" style={{ transform: `translateX(${ind.x}px)`, width: ind.w }} />}
      {items.map(({ id, label: l, icon: Icon, onSelect }) => (
        <button key={id} data-id={id} type="button" className="nd-fnav__item" aria-current={current === id ? 'page' : undefined} onClick={onSelect}>
          <Icon size={22} strokeWidth={current === id ? 2.2 : 1.8} aria-hidden="true" />
          <span>{l}</span>
        </button>
      ))}
    </nav>
  );
}
