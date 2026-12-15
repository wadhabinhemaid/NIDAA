import { Skeleton } from '../ui/index.jsx';
import { useT } from '../i18n.js';

const CARDS = [
  { key: 'total', label: 'cardTotal', tone: 'total', filter: {} },
  { key: 'urgent', label: 'cardUrgent', tone: 'urgent', filter: { priority: 'urgent' } },
  { key: 'unassigned', label: 'cardUnassigned', tone: 'new', filter: { status: 'new' } },
  { key: 'resolved', label: 'cardResolved', tone: 'resolved', filter: { status: 'resolved' } },
];

const isActive = (card, f) => {
  if (card.key === 'total') return !f.category && !f.priority && !f.status && !f.query;
  return Object.entries(card.filter).every(([k, v]) => f[k] === v);
};

/** Clicking a card applies its filter (and only that one); "total" clears all filters. */
export function SummaryCards({ counts, filters, onApply }) {
  const { t } = useT();
  return (
    <div className="ops-cards" role="group" aria-label={t('cardHint')}>
      {CARDS.map((c) => {
        const active = isActive(c, filters);
        return (
          <button
            key={c.key}
            type="button"
            className={`ops-card ops-card--${c.tone} ${active ? 'is-active' : ''}`}
            aria-pressed={active}
            data-testid={`card-${c.key}`}
            onClick={() => onApply({ category: '', priority: '', status: '', query: '', ...c.filter })}
          >
            <span className="ops-card__label">{t(c.label)}</span>
            <span key={counts ? counts[c.key] : 'loading'} className={`ops-card__value ${counts ? 'ops-pop' : ''}`} dir="ltr">
              {counts ? counts[c.key] : <Skeleton width="2.5ch" height="1em" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
