import { WifiOff, CloudOff, Timer, FileWarning, AlertTriangle, SearchX } from 'lucide-react';
export function errorCopy(err, t, context) {
  const k = err?.kind;
  if (k === 'network') return { icon: WifiOff, title: t('netTitle'), msg: t('netMsg'), tone: 'warning' };
  if (k === 'unavailable') return { icon: CloudOff, title: t('aiTitle'), msg: t('aiMsg'), tone: 'warning' };
  if (k === 'timeout') return { icon: Timer, title: t('timeoutTitle'), msg: t('timeoutMsg'), tone: 'warning' };
  if (k === 'input') return { icon: FileWarning, title: t('inputTitle'), msg: visitorGuidance(err) || t('inputMsg'), tone: 'warning' };
  if (k === 'not_found' || k === 'auth') return { icon: SearchX, title: t('invalidTitle'), msg: t('invalidMsg'), tone: 'neutral' };
  if (context === 'submit') return { icon: AlertTriangle, title: t('submitFailTitle'), msg: t('submitFailMsg'), tone: 'danger' };
  return { icon: AlertTriangle, title: t('serverTitle'), msg: t('serverMsg'), tone: 'danger' };
}
/**
 * The M01 language engine rejects unclear audio with a message written for the visitor, already in
 * their language, that always ends with the 911 / 997 emergency guidance. Show that text instead of
 * the generic copy. Other 422 messages (upload limits, validation) are technical English and stay hidden.
 */
export function visitorGuidance(err) {
  const m = typeof err?.message === 'string' ? err.message.trim() : '';
  return m && m.length <= 1000 && /(^|\D)997(\D|$)/.test(m) ? m : null;
}

export const errorCode = (err) => (err ? [err.code, err.status || null].filter(Boolean).join(' · ') : '');
