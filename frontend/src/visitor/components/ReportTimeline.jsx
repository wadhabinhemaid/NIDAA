import { Inbox, UserCheck, HeartHandshake, CircleCheckBig, CircleHelp } from 'lucide-react';
import { REPORT_STATUS } from '../services/contract.js';
import { useVisitor } from '../state/VisitorContext.jsx';

const ICONS = { new: Inbox, assigned: UserCheck, in_progress: HeartHandshake, resolved: CircleCheckBig };

/**
 * ReportTimeline — highlights ONLY the status the backend returned. Earlier steps are drawn as
 * passed (status is linear); timestamps appear only when the server sends a history array.
 * The progress line animates when the status changes.
 */
export default function ReportTimeline({ status, history }) {
  const { t, lang } = useVisitor();
  const idx = REPORT_STATUS.indexOf(status);
  const fmt = (iso) => { try { return new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }).format(new Date(iso)); } catch { return ''; } };
  const at = (s) => (Array.isArray(history) ? history.find((h) => h.status === s)?.at : null);
  if (idx === -1) {
    return (
      <ol className="v-timeline"><li data-state="current"><span className="v-tl__node"><CircleHelp size={20} /></span>
        <div><p className="v-tl__title">{t('unknownStatus')}: <span className="nd-ltr">{String(status)}</span></p></div></li></ol>
    );
  }
  return (
    <div className="v-tl" style={{ '--tl-p': idx / (REPORT_STATUS.length - 1) }}>
      <span className="v-tl__track" aria-hidden="true"><i /></span>
      <ol className="v-timeline" aria-label={t('currentStatus')}>
        {REPORT_STATUS.map((s, i) => {
          const Icon = ICONS[s];
          const state = i < idx ? 'past' : i === idx ? 'current' : 'future';
          const when = at(s);
          return (
            <li key={`${s}-${state}`} data-state={state} aria-current={state === 'current' ? 'step' : undefined} style={{ animationDelay: `${i * 90}ms` }}>
              <span className="v-tl__node"><Icon size={20} strokeWidth={2} aria-hidden="true" /></span>
              <div>
                <p className="v-tl__title">{t(`status_${s}`)}{state === 'current' && <span className="nd-sr-only"> — {t('currentStatus')}</span>}</p>
                {state === 'current' && <p className="v-tl__desc">{t(`statusDesc_${s}`)}</p>}
                {when && <p className="v-tl__time">{fmt(when)}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
