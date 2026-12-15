/**
 * Every error state must carry at least one recovery action.
 * actions: [{ label, onClick, variant, icon }]
 */
import PrimaryButton from './PrimaryButton.jsx';

export default function ErrorState({ icon: Icon, tone = 'warning', title, message, code, actions = [], children }) {
  return (
    <div className="nd-state" role="alert">
      {Icon && <div className="nd-state__icon" data-tone={tone}><Icon size={32} strokeWidth={1.8} aria-hidden="true" /></div>}
      <p className="nd-state__title">{title}</p>
      {message && <p className="nd-state__msg">{message}</p>}
      {children}
      {actions.length > 0 && (
        <div className="nd-state__actions">
          {actions.map((a, i) => (
            <PrimaryButton key={i} variant={a.variant || (i === 0 ? 'primary' : 'glass')} icon={a.icon} iconEnd={a.iconEnd} onClick={a.onClick} href={a.href}>
              {a.label}
            </PrimaryButton>
          ))}
        </div>
      )}
      {code && <p className="nd-state__code nd-ltr">{code}</p>}
    </div>
  );
}
