import { useParallax } from './motion.js';
import { StarLattice } from './Pattern.jsx';

/** Fixed atmospheric backdrop: aurora light, architectural arcade, lattice, pearls — with gentle parallax. */
export default function Atmosphere({ variant = 'default' }) {
  useParallax();
  return (
    <div className="nd-atmos" aria-hidden="true" data-variant={variant}>
      <div className="nd-atmos__mesh" />
      <div className="nd-atmos__light" />
      <div className="nd-atmos__arcade">
        {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} />)}
      </div>
      <StarLattice className="nd-atmos__lattice" size={64} stroke="#07574B" opacity={0.08} />
      <div className="nd-pearl nd-par-1" style={{ width: 110, height: 110, top: '64%', insetInlineStart: '-30px' }} />
      <div className="nd-pearl nd-par-2" style={{ width: 40, height: 40, top: '17%', insetInlineStart: '11%' }} />
      <div className="nd-pearl nd-pearl--glass nd-par-3" style={{ width: 170, height: 170, bottom: '-56px', insetInlineEnd: '7%' }} />
      <div className="nd-atmos__grain" />
    </div>
  );
}
