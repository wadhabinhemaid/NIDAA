import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { colors } from '../../shared/ui/tokens.js';
import SchematicMap from './SchematicMap.jsx';

const MADINAH_VIEW = { center: [24.4672, 39.6111], zoom: 14 };
// VITE_MAP_MODE: 'auto' (Leaflet/OSM, falls back to schematic if tiles fail) | 'schematic'
const MODE = import.meta.env.VITE_MAP_MODE === 'schematic' ? 'schematic' : 'auto';

const pinSvg = (fill) => `<svg class="v-marker__pin" viewBox="0 0 40 48" aria-hidden="true"><path d="M20 47C13 38 3 30 3 19a17 17 0 0 1 34 0c0 11-10 19-17 28Z" fill="${fill}"/><circle cx="20" cy="19" r="6.5" fill="${colors.ivory50}"/></svg>`;
const icons = {
  landmark: () => L.divIcon({ className: 'v-marker v-marker--landmark', html: pinSvg(colors.emerald800), iconSize: [40, 48], iconAnchor: [20, 46] }),
  candidate: () => L.divIcon({ className: 'v-marker v-marker--landmark', html: pinSvg(colors.teal600), iconSize: [40, 48], iconAnchor: [20, 46] }),
  manual: () => L.divIcon({ className: 'v-marker v-marker--manual', html: pinSvg(colors.gold400), iconSize: [40, 48], iconAnchor: [20, 46] }),
  gps: () => L.divIcon({ className: 'v-marker v-marker--gps', html: '<span class="v-marker__dot"></span>', iconSize: [44, 44], iconAnchor: [22, 22] }),
};

/**
 * markers: [{ id, kind: 'landmark'|'candidate'|'gps'|'manual', lat, lng, label, accuracy }]
 * Never invents coordinates: markers without numeric lat/lng are skipped.
 */
export default function LocationMap(props) {
  const [failed, setFailed] = useState(MODE === 'schematic');
  if (failed) return <SchematicMap {...props} />;
  return <LeafletMap {...props} onTilesFailed={() => setFailed(true)} />;
}

function LeafletMap({ markers = [], picking = false, onPick, label, onTilesFailed }) {
  const el = useRef(null); const map = useRef(null); const layer = useRef(null);
  const pickRef = useRef(onPick); pickRef.current = onPick;
  const pickingRef = useRef(picking); pickingRef.current = picking;

  useEffect(() => {
    const m = L.map(el.current, { zoomControl: true, ...MADINAH_VIEW });
    let ok = 0; let bad = 0;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' })
      .on('tileload', () => { ok++; })
      .on('tileerror', () => { bad++; if (!ok && bad >= 3) onTilesFailed?.(); })
      .addTo(m);
    m.attributionControl.setPrefix(false);
    layer.current = L.layerGroup().addTo(m);
    m.on('click', (e) => pickingRef.current && pickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(el.current);
    return () => { ro.disconnect(); m.remove(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current; if (!m) return;
    layer.current.clearLayers();
    const pts = [];
    markers.forEach((mk) => {
      if (typeof mk.lat !== 'number' || typeof mk.lng !== 'number') return;
      const ll = [mk.lat, mk.lng]; pts.push(ll);
      if (mk.kind === 'gps' && mk.accuracy) L.circle(ll, { radius: Math.min(mk.accuracy, 500), color: '#2f6fb0', weight: 1, fillOpacity: 0.08 }).addTo(layer.current);
      L.marker(ll, { icon: (icons[mk.kind] || icons.landmark)(), title: mk.label, alt: mk.label, keyboard: false })
        .bindTooltip(mk.label, { direction: 'top', offset: [0, mk.kind === 'gps' ? -14 : -44] }).addTo(layer.current);
    });
    if (pts.length === 1) m.setView(pts[0], 16, { animate: true });
    else if (pts.length > 1) m.fitBounds(pts, { padding: [60, 60], maxZoom: 17 });
  }, [markers]);

  return (
    <div className="v-map" data-picking={picking} role="region" aria-label={label}>
      <div ref={el} style={{ position: 'absolute', inset: 0 }} />
    </div>
  );
}
