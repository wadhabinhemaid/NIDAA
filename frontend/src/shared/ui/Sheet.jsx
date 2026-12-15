import { useEffect, useRef, useState } from 'react';

/** Glass bottom sheet (centered dialog on tablet/desktop). Spring entrance, Escape/backdrop/drag-down to close. */
export default function Sheet({ open, onClose, labelledBy, children, wide = false }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [dy, setDy] = useState(0);
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    ref.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); setDy(0); };
  }, [open, onClose]);
  if (!open) return null;
  const start = (e) => { drag.current = e.clientY; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = (e) => { if (drag.current != null) setDy(Math.max(0, e.clientY - drag.current)); };
  const end = () => { if (dy > 90) onClose?.(); setDy(0); drag.current = null; };
  return (
    <div className="nd-sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={labelledBy}
        className={`nd-sheet nd-glass nd-glass--strong ${wide ? 'nd-sheet--wide' : ''}`}
        style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}>
        <div className="nd-sheet__grab" aria-hidden="true" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />
        {children}
      </div>
    </div>
  );
}
