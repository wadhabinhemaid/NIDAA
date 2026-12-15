import { useMemo, useRef } from 'react';
import { LANDMARKS, landmarkName } from '../demo/landmarks.js';
import { StarLattice } from '../../shared/ui/index.js';

const K = Math.cos((24.47 * Math.PI) / 180);
const proj = (lat, lng) => ({ x: lng * K * 10000, y: -lat * 10000 });
const unproj = (x, y) => ({ lat: -y / 10000, lng: x / (K * 10000) });
const ALL = LANDMARKS.map((l) => ({ ...l, ...proj(l.lat, l.lng) }));
const RING_M = [250, 500, 1000];
const M_PER_UNIT = 111320 / 10000; // 1 unit ≈ 11.1 m

/**
 * Schematic map used when street tiles are unavailable (sandboxed preview, offline, tile outage).
 * It shows ONLY real data: the team's 10 reference landmarks (landmarks.json) and the markers
 * passed in. It draws no streets, so it never implies street-level accuracy.
 */
export default function SchematicMap({ markers = [], picking, onPick, lang, label, note }) {
  const svg = useRef(null);
  const pts = markers.filter((m) => typeof m.lat === 'number' && typeof m.lng === 'number').map((m) => ({ ...m, ...proj(m.lat, m.lng) }));
  const view = useMemo(() => {
    const src = pts.length ? pts : ALL;
    const xs = src.map((p) => p.x); const ys = src.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2; const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const span = Math.max(pts.length ? 150 : 0, (Math.max(...xs) - Math.min(...xs)) * 1.6, (Math.max(...ys) - Math.min(...ys)) * 1.6, pts.length ? 0 : 900);
    return { cx, cy, w: span, h: span * 1.1 };
  }, [JSON.stringify(pts.map((p) => [p.x, p.y]))]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = view.w / 400; // visual scale for strokes/labels
  const focus = pts[0];

  const click = (e) => {
    if (!picking || !svg.current) return;
    const pt = svg.current.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.current.getScreenCTM().inverse());
    onPick?.(unproj(p.x, p.y));
  };

  return (
    <div className="v-smap" data-picking={picking} role="region" aria-label={label}>
      <StarLattice className="v-smap__lattice" size={40} stroke="#07574B" opacity={0.12} />
      <svg ref={svg} className="v-smap__svg" viewBox={`${view.cx - view.w / 2} ${view.cy - view.h / 2} ${view.w} ${view.h}`} preserveAspectRatio="xMidYMid slice" onClick={click}>
        {focus && RING_M.map((m, i) => (
          <g key={m} className="v-smap__ring" style={{ animationDelay: `${i * 120}ms` }}>
            <circle cx={focus.x} cy={focus.y} r={m / M_PER_UNIT} strokeWidth={s} strokeDasharray={`${4 * s} ${4 * s}`} />
            <text x={focus.x + m / M_PER_UNIT + 4 * s} y={focus.y - 3 * s} fontSize={9 * s}>{m >= 1000 ? `${m / 1000} km` : `${m} m`}</text>
          </g>
        ))}
        {ALL.map((l) => (
          <g key={l.id} className="v-smap__ref">
            <circle cx={l.x} cy={l.y} r={3.2 * s} />
            <text x={l.x + 6 * s} y={l.y + 3 * s} fontSize={10 * s}>{landmarkName(l, lang)}</text>
          </g>
        ))}
        {pts.map((m, i) => (
          <g key={m.id} className={`v-smap__mk v-smap__mk--${m.kind}`} transform={`translate(${m.x} ${m.y})`} style={{ animationDelay: `${180 + i * 140}ms` }}>
            {m.kind === 'gps' ? (
              <>
                {m.accuracy && <circle className="v-smap__acc" r={Math.min(m.accuracy, 500) / M_PER_UNIT} />}
                <circle className="v-smap__pulse" r={9 * s} />
                <circle className="v-smap__dot" r={5.5 * s} strokeWidth={2.4 * s} />
              </>
            ) : (
              <g transform={`scale(${s})`}>
                <path className="v-smap__pin" d="M0 0C-6-8-13-13-13-22a13 13 0 0 1 26 0c0 9-7 14-13 22Z" />
                <circle cy="-22" r="5" fill="#F6F4ED" />
              </g>
            )}
            <title>{m.label}</title>
          </g>
        ))}
      </svg>
      <div className="v-smap__compass" aria-hidden="true">N</div>
      <div className="v-smap__note">{note}</div>
    </div>
  );
}
