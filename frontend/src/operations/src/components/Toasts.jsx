import { useEffect } from 'react';
import { useT } from '../i18n.js';

const LIFETIME_MS = 6000;

function Toast({ toast, onDismiss, onOpen }) {
  const { t } = useT();
  useEffect(() => {
    const id = setTimeout(() => onDismiss(toast.id), LIFETIME_MS);
    return () => clearTimeout(id);
  }, [toast.id, onDismiss]);

  return (
    <div className={`ops-toast ops-toast--${toast.tone}`} data-testid="toast">
      <span className="ops-toast__icon" aria-hidden="true">{toast.tone === 'new' ? '●' : '✓'}</span>
      <div className="ops-toast__text">
        <strong>{toast.title}</strong>
        {toast.body && <span>{toast.body}</span>}
      </div>
      {toast.reportId && (
        <button type="button" className="ops-toast__action" onClick={() => { onOpen(toast.reportId); onDismiss(toast.id); }}>
          {t('toastOpen')}
        </button>
      )}
      <button type="button" className="ops-toast__close" aria-label={t('toastDismiss')} onClick={() => onDismiss(toast.id)}>×</button>
    </div>
  );
}

/** Polite live region, stacked at the bottom on the inline-end side. */
export function Toasts({ toasts, onDismiss, onOpen }) {
  return (
    <div className="ops-toasts" role="status" aria-live="polite">
      {toasts.map((toast) => <Toast key={toast.id} toast={toast} onDismiss={onDismiss} onOpen={onOpen} />)}
    </div>
  );
}
