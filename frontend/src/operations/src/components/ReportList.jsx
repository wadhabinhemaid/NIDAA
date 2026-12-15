import { useEffect, useRef } from 'react';
import { Chip, Skeleton } from '../ui/index.jsx';
import { useT } from '../i18n.js';
import { formatUtc, mapPlacement } from '../lib/reports.js';

const FIRST_DIR = { priority: 'desc', time: 'desc', status: 'asc' };

function LocationCell({ report }) {
  const { t } = useT();
  const p = mapPlacement(report);
  if (p === 'landmark') return <span className="ops-loc ops-loc--approx" title={t('approximate')}>◌ <bdi>{report.location.landmark_name ?? t('approxShort')}</bdi></span>;
  if (p === 'gps') return <span className="ops-loc ops-loc--gps" title={t('gpsLabel')}>● {t('gpsShort')}</span>;
  return <span className="ops-loc ops-loc--none">— {t('unknownShort')}</span>;
}

function SortHeader({ col, label, sort, onSort, className = '' }) {
  const { t } = useT();
  const active = sort.key === col;
  const ariaSort = active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const next = active ? { key: col, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: col, dir: FIRST_DIR[col] };
  return (
    <th scope="col" aria-sort={ariaSort} className={className}>
      <button
        type="button"
        className={`ops-sort ${active ? 'is-active' : ''}`}
        onClick={() => onSort(next)}
        aria-label={`${t('sortBy', { col: label })}${active ? ` (${t(sort.dir === 'asc' ? 'sortAsc' : 'sortDesc')})` : ''}`}
        data-testid={`sort-${col}`}
      >
        {label}
        <span className="ops-sort__arrow" aria-hidden="true">{active ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
      </button>
    </th>
  );
}

export function ReportList({
  reports, loading, selectedId, onSelect, onAssign, sort, onSort,
  unseen, fresh, busyIds, compact, emptyMessage, emptyHint,
}) {
  const { t } = useT();
  const body = useRef(null);

  // Keep the selected row visible (selection may come from the map or the keyboard).
  useEffect(() => {
    if (!selectedId || !body.current) return;
    // ids are schema-validated UUIDs, so they are safe inside the attribute selector.
    body.current.querySelector(`[data-report-id="${selectedId}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [selectedId]);

  const colCount = compact ? 5 : 6;

  return (
    <div className="ops-list" aria-label={t('reportsList')}>
      <table className={`ops-table ${compact ? 'is-compact' : ''}`}>
        <thead>
          <tr>
            <SortHeader col="priority" label={t('colPriority')} sort={sort} onSort={onSort} />
            <th scope="col">{t('colCategory')}</th>
            <SortHeader col="status" label={t('colStatus')} sort={sort} onSort={onSort} />
            <SortHeader col="time" label={t('colCreated')} sort={sort} onSort={onSort} />
            {!compact && <th scope="col">{t('colLocation')}</th>}
            <th scope="col" className="ops-col-actions">{t('colActions')}</th>
          </tr>
        </thead>
        <tbody ref={body}>
          {loading &&
            Array.from({ length: 7 }, (_, i) => (
              <tr key={`sk${i}`} className="ops-row-skeleton" data-testid="skeleton-row">
                {Array.from({ length: colCount }, (__, j) => (
                  <td key={j}><Skeleton height="0.9em" width={`${45 + ((i + j) % 3) * 20}%`} /></td>
                ))}
              </tr>
            ))}
          {!loading &&
            reports.map((r) => {
              const selected = r.id === selectedId;
              const isUnseen = unseen.has(r.id);
              const canAssign = r.status === 'new';
              return (
                <tr
                  key={r.id}
                  data-testid="report-row"
                  data-report-id={r.id}
                  data-status={r.status}
                  aria-selected={selected}
                  className={[
                    'ops-row', `ops-row--${r.assistance.priority}`,
                    selected && 'is-selected', fresh.has(r.id) && 'is-fresh', isUnseen && 'is-unseen',
                  ].filter(Boolean).join(' ')}
                  tabIndex={0}
                  onClick={() => onSelect(r.id)}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelect(r.id); }
                  }}
                >
                  <td>
                    <Chip tone={r.assistance.priority} dot>{t(`pri_${r.assistance.priority}`)}</Chip>
                    {isUnseen && <Chip tone="fresh" className="ops-unseen" data-testid="unopened-badge">{t('unopened')}</Chip>}
                  </td>
                  <td>
                    <div className="ops-nowrap">
                      {t(`cat_${r.assistance.category}`)}
                      {r.assistance.needs_review && <span className="ops-review-flag" title={t('needsReview')} aria-label={t('needsReview')}>!</span>}
                    </div>
                    <div className="ops-muted ops-small">{t(`rt_${r.assistance.route}`)}</div>
                  </td>
                  <td><Chip tone={r.status}>{t(`st_${r.status}`)}</Chip></td>
                  <td dir="ltr" className="ops-mono"><time dateTime={r.created_at}>{formatUtc(r.created_at).replace('T', ' ')}</time></td>
                  {!compact && <td><LocationCell report={r} /></td>}
                  <td className="ops-col-actions" onClick={(e) => e.stopPropagation()}>
                    <div className="ops-quick">
                      <button type="button" className="ops-quick__btn" onClick={() => onSelect(r.id)} data-testid="quick-open">
                        {t('actionOpen')}
                      </button>
                      <button
                        type="button"
                        className="ops-quick__btn ops-quick__btn--primary"
                        disabled={!canAssign || busyIds.has(r.id)}
                        title={canAssign ? undefined : t('assignOnlyNew')}
                        onClick={() => onAssign(r.id)}
                        data-testid="quick-assign"
                      >
                        {t('actionAssign')}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
      {!loading && reports.length === 0 && (
        <div className="ops-empty" data-testid="empty-state">
          <div className="ops-empty__icon" aria-hidden="true">☰</div>
          <p>{emptyMessage}</p>
          {emptyHint && <p className="ops-muted">{emptyHint}</p>}
        </div>
      )}
    </div>
  );
}
