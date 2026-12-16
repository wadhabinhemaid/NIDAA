import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Skeleton } from '../ui/index.jsx';
import { useT } from '../i18n.js';
import { mapPlacement } from '../lib/reports.js';
import { density } from '../lib/density.js';
import { clusterByPixels, topPriority } from '../lib/cluster.js';

const MEDINA = [24.4672, 39.6111];
const CLUSTER_RADIUS_PX = 40;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Marker colors come from the design tokens, so tokens.css stays the single source (incl. dark mode). */
function token(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function markerStyle(report, selected) {
  const approximate = mapPlacement(report) === 'landmark';
  const color = token(`--nidaa-pri-${report.assistance.priority}`) || token('--nidaa-pri-normal');
  return {
    radius: selected ? 13 : 9,
    color: selected ? token('--nidaa-text') : color,
    weight: selected ? 4 : 2,
    opacity: 1,
    fillColor: color,
    fillOpacity: selected ? 0.75 : 0.45,
    dashArray: approximate ? '5 4' : null,
  };
}

/**
 * Leaflet / OpenStreetMap with screen-space clustering. Draws only reports with a mapPlacement,
 * only at the coordinates the backend returned (clusters sit at the mean of real coordinates
 * and never move a report). Matched landmarks: dashed + APPROXIMATE; GPS: solid + visitor GPS.
 */
export function MapView({ reports, selectedId, onSelect, loading = false }) {
  const { t, lang } = useT();
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const zoomCtl = useRef(null);
  const byId = useRef(new Map()); // report id -> { layer, single }
  const fitted = useRef(false);
  const latest = useRef({});
  const [heat, setHeat] = useState(false);
  const cells = useMemo(() => heat ? density(reports) : [], [heat, reports]);
  latest.current = { reports, selectedId, onSelect, t, lang, heat, cells };
  // Legend starts open on wide screens and collapsed on small maps, where it would cover markers.
  const [legendOpen, setLegendOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 1100);

  const placeable = useCallback(() => latest.current.reports.filter((r) => mapPlacement(r)), []);

  const render = useCallback(() => {
    const m = map.current;
    if (!m) return;
    const { selectedId: sel, t: tr, lang: lg, onSelect: select } = latest.current;
    const dir = lg === 'ar' ? 'rtl' : 'ltr';
    layer.current.clearLayers();
    byId.current.clear();
    if (latest.current.heat) {
      m.closePopup();
      for (const {center, count} of latest.current.cells) {
        const color = token(count >= 10 ? '--nidaa-pri-urgent' : count >= 6 ? '--nidaa-pri-high' : '--nidaa-warn-border');
        L.circle(center, {radius: 130, color, weight: 1, fillOpacity: .62})
          .bindTooltip(String(count), {permanent: true, direction: 'center'}).addTo(layer.current);
      }
      return;
    }

    const items = placeable().map((r) => {
      const p = m.latLngToLayerPoint([r.location.lat, r.location.lng]);
      return { id: r.id, x: p.x, y: p.y, report: r };
    });

    for (const group of clusterByPixels(items, CLUSTER_RADIUS_PX)) {
      if (group.items.length === 1) {
        const r = group.items[0].report;
        const placement = mapPlacement(r);
        const marker = L.circleMarker([r.location.lat, r.location.lng], markerStyle(r, r.id === sel));
        const where =
          placement === 'landmark'
            ? `<div class="ops-popup__approx">${esc(tr('approxBadge'))}</div><div dir="auto">${esc(r.location.landmark_name ?? '—')}</div><div class="ops-popup__note">${esc(tr('approximate'))}</div>`
            : `<div class="ops-popup__gps">${esc(tr('gpsShort'))}</div><div class="ops-popup__note">${esc(tr('gpsLabel'))}</div>`;
        const head = `<div><strong>${esc(tr(`cat_${r.assistance.category}`))}</strong> · ${esc(tr(`pri_${r.assistance.priority}`))}</div>`;
        marker.bindPopup(
          `<div class="ops-popup" dir="${dir}">${head}<div>${esc(tr('colStatus'))}: ${esc(tr(`st_${r.status}`))}</div>${where}</div>`,
          { autoPan: true, autoPanPadding: [16, 16] },
        );
        // Hover preview.
        const previewWhere = placement === 'landmark' ? `${tr('approxBadge')} · ${r.location.landmark_name ?? ''}` : tr('gpsShort');
        marker.bindTooltip(
          `<div class="ops-preview" dir="${dir}">${head}<div>${esc(previewWhere)}</div></div>`,
          { direction: 'top', offset: [0, -8], className: 'ops-tooltip' },
        );
        marker.on('click', () => select(r.id));
        marker.addTo(layer.current);
        byId.current.set(r.id, { layer: marker, single: true });
        continue;
      }

      const reportsIn = group.items.map((i) => i.report);
      const top = topPriority(reportsIn.map((r) => r.assistance.priority));
      const containsSel = reportsIn.some((r) => r.id === sel);
      const n = reportsIn.length;
      const center = m.layerPointToLatLng([group.x, group.y]);
      const icon = L.divIcon({
        className: '',
        html: `<span class="ops-cluster ops-cluster--${top}${containsSel ? ' is-selected' : ''}" dir="ltr">${n}</span>`,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
      });
      const cluster = L.marker(center, { icon, keyboard: true, title: tr('clusterLabel', { n }) });
      cluster.bindTooltip(
        `<div class="ops-preview" dir="${dir}"><strong>${esc(tr('clusterLabel', { n }))}</strong><div>${esc(tr('clusterHint'))}</div></div>`,
        { direction: 'top', offset: [0, -18], className: 'ops-tooltip' },
      );
      const bounds = L.latLngBounds(reportsIn.map((r) => [r.location.lat, r.location.lng]));
      cluster.on('click', () => {
        const samePlace = bounds.getNorthEast().equals(bounds.getSouthWest());
        if (!samePlace && m.getZoom() < m.getMaxZoom()) {
          m.flyToBounds(bounds.pad(0.6), { duration: 0.5, maxZoom: m.getMaxZoom() });
          return;
        }
        // Reports at the same coordinates cannot be separated honestly: list them instead.
        const list = reportsIn
          .map((r) => `<li><button type="button" data-report-id="${esc(r.id)}">${esc(tr(`pri_${r.assistance.priority}`))} · ${esc(tr(`cat_${r.assistance.category}`))} · ${esc(tr(`st_${r.status}`))}</button></li>`)
          .join('');
        cluster.bindPopup(`<div class="ops-popup" dir="${dir}"><strong>${esc(tr('clusterLabel', { n }))}</strong><ul class="ops-cluster-list">${list}</ul></div>`).openPopup();
      });
      cluster.addTo(layer.current);
      for (const r of reportsIn) byId.current.set(r.id, { layer: cluster, single: false });
    }
  }, [placeable]);

  const openSelected = useCallback(() => {
    const entry = latest.current.selectedId && byId.current.get(latest.current.selectedId);
    if (entry?.single) {
      entry.layer.bringToFront();
      entry.layer.openPopup();
    }
  }, []);

  // Map setup.
  useEffect(() => {
    const m = L.map(el.current, { zoomControl: false }).setView(MEDINA, 13);
    map.current = m;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on('zoomend', () => { render(); openSelected(); });
    m.on('popupopen', (e) => {
      const root = e.popup.getElement();
      const close = root?.querySelector('.leaflet-popup-close-button');
      close?.setAttribute('aria-label', latest.current.t('close'));
      close?.setAttribute('title', latest.current.t('close'));
      root?.querySelectorAll('[data-report-id]').forEach((b) =>
        b.addEventListener('click', () => latest.current.onSelect(b.getAttribute('data-report-id'))),
      );
    });
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
    };
  }, [render, openSelected]);

  // Localized zoom buttons.
  useEffect(() => {
    zoomCtl.current?.remove();
    zoomCtl.current = L.control.zoom({ position: 'topleft', zoomInTitle: t('zoomIn'), zoomOutTitle: t('zoomOut') }).addTo(map.current);
  }, [t]);

  // Rebuild only when something visible changes (polling returns new arrays every few seconds).
  const signature = useMemo(
    () =>
      lang +
      JSON.stringify(
        reports.map((r) => [r.id, r.status, r.assistance.priority, r.assistance.category,
          r.location.status, r.location.source, r.location.lat, r.location.lng, r.location.landmark_name]),
      ),
    [reports, lang],
  );

  const fitAll = useCallback(() => {
    const pts = latest.current.heat ? latest.current.cells.map(c => c.center) : placeable().map((r) => [r.location.lat, r.location.lng]);
    if (pts.length) map.current.flyToBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 16, duration: 0.5 });
  }, [placeable]);

  useEffect(() => {
    render();
    if (heat) fitAll();
  }, [heat, render, fitAll]);

  useEffect(() => {
    render();
    if (!latest.current.heat && !fitted.current && placeable().length > 0) {
      const pts = placeable().map((r) => [r.location.lat, r.location.lng]);
      map.current.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 15 });
      fitted.current = true;
    }
    openSelected();
  }, [signature, render, placeable, openSelected]);

  // Selection: zoom to the report and highlight it (or the cluster that holds it).
  useEffect(() => {
    const m = map.current;
    const r = latest.current.reports.find((x) => x.id === selectedId);
    render();
    if (latest.current.heat || !r || !mapPlacement(r)) {
      m.closePopup();
      return;
    }
    m.once('moveend', () => latest.current.selectedId === selectedId && openSelected());
    m.flyTo([r.location.lat, r.location.lng], Math.max(m.getZoom(), 16), { duration: 0.6 });
  }, [selectedId, render, openSelected]);

  // Re-color markers when the theme changes (colors come from tokens).
  useEffect(() => {
    const obs = new MutationObserver(() => render());
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, [render]);

  const unmapped = reports.filter((r) => !mapPlacement(r)).length;

  return (
    <div className="ops-map-wrap" aria-label={t('mapTitle')}>
      <div ref={el} className="ops-map" dir="ltr" data-testid="ops-map" />
      {loading && (
        <div className="ops-map-loading" role="status">
          <Skeleton width="100%" height="100%" />
          <span className="nd-sr-only">{t('mapLoading')}</span>
        </div>
      )}
      <button type="button" className="ops-map-fit" onClick={fitAll} data-testid="fit-all">
        <span aria-hidden="true">⤢</span> {t('fitAll')}
      </button>
      <button type="button" className="ops-map-fit" style={{top: 58}} aria-pressed={heat} onClick={() => setHeat(v => !v)}>
        {lang === 'ar' ? (heat ? 'عرض البلاغات' : 'الخريطة الحرارية') : (heat ? 'Report pins' : 'Heat map')}
      </button>
      {heat ? <div className="ops-legend" role="status">
        <strong>{lang === 'ar' ? 'بلاغات كل منطقة' : 'Reports per area'}</strong>
        <div dir="ltr">🟡 3–5　🟠 6–9　🔴 10+</div>
        <div>{lang === 'ar' ? 'تظهر المناطق من ٣ بلاغات فأكثر' : 'Only areas with 3+ reports are shown'}</div>
        {!cells.length && <div>{lang === 'ar' ? 'لا توجد كثافة كافية ضمن النتائج' : 'No qualifying areas in these results'}</div>}
      </div> : <div className={`ops-legend ${legendOpen ? '' : 'is-collapsed'}`} data-testid="map-legend">
        <button type="button" className="ops-legend__title" aria-expanded={legendOpen} onClick={() => setLegendOpen((o) => !o)}>
          {t('legendTitle')} <span aria-hidden="true">{legendOpen ? '▾' : '▸'}</span>
        </button>
        {['urgent', 'high', 'normal'].map((p) => (
          <div key={p} className="ops-legend__row">
            <span className={`ops-legend__swatch ops-legend__swatch--${p}`} aria-hidden="true" />
            {t(`pri_${p}`)}
          </div>
        ))}
        <div className="ops-legend__row ops-legend__note"><span className="ops-legend__ring ops-legend__ring--dashed" aria-hidden="true" />{t('legendApprox')}</div>
        <div className="ops-legend__row ops-legend__note"><span className="ops-legend__ring" aria-hidden="true" />{t('legendGps')}</div>
        <div className="ops-legend__row ops-legend__note"><span className="ops-legend__count" aria-hidden="true">2</span>{t('legendCluster')}</div>
        <div className="ops-legend__row ops-legend__note" data-testid="unmapped-count">{t('notOnMapCount')} <strong dir="ltr">{unmapped}</strong></div>
      </div>}
    </div>
  );
}
