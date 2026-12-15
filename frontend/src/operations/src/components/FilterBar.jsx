import { Button, Chip, Field } from '../ui/index.jsx';
import { useT } from '../i18n.js';
import { CATEGORIES, PRIORITIES, REPORT_STATUSES } from '../lib/reports.js';

export const EMPTY_FILTERS = { category: '', priority: '', status: '', query: '' };

export function FilterBar({ value, onChange, resultCount, children }) {
  const { t } = useT();
  const set = (patch) => onChange({ ...value, ...patch });

  const chips = [
    value.query && { key: 'query', label: `${t('searchLabel')}: “${value.query}”` },
    value.category && { key: 'category', label: `${t('filterCategory')}: ${t(`cat_${value.category}`)}` },
    value.priority && { key: 'priority', label: `${t('filterPriority')}: ${t(`pri_${value.priority}`)}` },
    value.status && { key: 'status', label: `${t('filterStatus')}: ${t(`st_${value.status}`)}` },
  ].filter(Boolean);

  return (
    <div className="ops-filterbar">
      <div className="ops-filterbar__controls">
        <Field label={t('searchLabel')} id="filter-search" className="ops-filterbar__search">
          <input
            id="filter-search"
            className="nd-input"
            type="search"
            placeholder={t('searchPlaceholder')}
            value={value.query}
            onChange={(e) => set({ query: e.target.value })}
          />
        </Field>
        <Field label={t('filterCategory')} id="filter-category">
          <select id="filter-category" className="nd-input" value={value.category} onChange={(e) => set({ category: e.target.value })}>
            <option value="">{t('all')}</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat_${c}`)}</option>)}
          </select>
        </Field>
        <Field label={t('filterPriority')} id="filter-priority">
          <select id="filter-priority" className="nd-input" value={value.priority} onChange={(e) => set({ priority: e.target.value })}>
            <option value="">{t('all')}</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{t(`pri_${p}`)}</option>)}
          </select>
        </Field>
        <Field label={t('filterStatus')} id="filter-status">
          <select id="filter-status" className="nd-input" value={value.status} onChange={(e) => set({ status: e.target.value })}>
            <option value="">{t('all')}</option>
            {REPORT_STATUSES.map((s) => <option key={s} value={s}>{t(`st_${s}`)}</option>)}
          </select>
        </Field>
      </div>
      <div className="ops-filterbar__chips" aria-label={t('activeFilters')} data-testid="active-filters">
        <span className="ops-muted" aria-live="polite" dir="auto">
          {t('resultsCount')} <bdi>{resultCount}</bdi>
        </span>
        {chips.map((c) => (
          <Chip key={c.key} tone="info" className="ops-filter-chip">
            {c.label}
            <button type="button" className="ops-filter-chip__x" aria-label={`${t('removeFilter')}: ${c.label}`} onClick={() => set({ [c.key]: '' })}>
              ×
            </button>
          </Chip>
        ))}
        {chips.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => onChange(EMPTY_FILTERS)}>
            {t('clearAll')}
          </Button>
        )}
        <span className="ops-filterbar__spacer" />
        {children}
      </div>
    </div>
  );
}
