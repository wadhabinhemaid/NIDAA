/**
 * Madinah-inspired geometry: an eight-point star lattice (khatam) and a softly
 * pointed arch. Used at low opacity as architectural texture — never as decoration
 * that competes with content.
 */
let uid = 0;
export function StarLattice({ size = 56, stroke = 'currentColor', opacity = 0.18, className = '', style }) {
  const id = `nd-lattice-${++uid}`;
  const s = size; const h = s / 2; const q = s * 0.29;
  return (
    <svg className={className} style={style} width="100%" height="100%" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width={s} height={s} patternUnits="userSpaceOnUse">
          <g fill="none" stroke={stroke} strokeWidth="1" opacity={opacity}>
            <rect x={h - q} y={h - q} width={q * 2} height={q * 2} />
            <rect x={h - q} y={h - q} width={q * 2} height={q * 2} transform={`rotate(45 ${h} ${h})`} />
            <circle cx={h} cy={h} r={q * 0.42} />
            <path d={`M0 0L${h - q} ${h - q}M${s} 0L${h + q} ${h - q}M0 ${s}L${h - q} ${h + q}M${s} ${s}L${h + q} ${h + q}`} />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/** Pointed arch path in a 100 × 140 box (spring line at y=52). */
export const ARCH_PATH = 'M0 140 V58 C0 26 22 8 50 0 C78 8 100 26 100 58 V140';

export function ArchFrame({ children, className = '', lattice = true }) {
  return (
    <div className={`nd-arch ${className}`}>
      <svg className="nd-arch__line" viewBox="-2 -2 104 144" preserveAspectRatio="none" aria-hidden="true">
        <path d={ARCH_PATH} fill="none" vectorEffect="non-scaling-stroke" />
        <path d="M8 140 V60 C8 32 27 16 50 9 C73 16 92 32 92 60 V140" fill="none" vectorEffect="non-scaling-stroke" className="nd-arch__inner" />
      </svg>
      <div className="nd-arch__fill">
        {lattice && <StarLattice className="nd-arch__lattice" size={44} stroke="#07574B" opacity={0.22} />}
      </div>
      <div className="nd-arch__content">{children}</div>
    </div>
  );
}
