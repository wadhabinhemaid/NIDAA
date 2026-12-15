// TEMPORARY SHIM for Member 03's shared UI (frontend/src/shared/ui/), which does not exist yet.
// Every operations component imports UI only from this file, so swapping to the real kit is a
// one-file change. All visual values live in ./tokens.css; ./ui.css only references them.
import './tokens.css';
import './ui.css';

export function Button({ variant = 'primary', size = 'md', className = '', type = 'button', ...props }) {
  return <button type={type} className={`nd-btn nd-btn--${variant} nd-btn--${size} ${className}`} {...props} />;
}

export function Card({ as: Tag = 'section', className = '', ...props }) {
  return <Tag className={`nd-card ${className}`} {...props} />;
}

/** tone: urgent|high|normal (priority), new|assigned|in_progress|resolved (status), warn|info|sim. */
export function Chip({ tone = 'normal', dot = false, children, className = '', ...props }) {
  return (
    <span className={`nd-chip nd-chip--${tone} ${className}`} {...props}>
      {dot && <span className="nd-chip__dot" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function Banner({ tone = 'info', children, className = '', ...props }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`nd-banner nd-banner--${tone} ${className}`} {...props}>
      {children}
    </div>
  );
}

export function Spinner({ label }) {
  return (
    <div className="nd-spinner" role="status" aria-live="polite">
      <span className="nd-spinner__dot" aria-hidden="true" /> {label}
    </div>
  );
}

export function Skeleton({ width = '100%', height = '1em', className = '' }) {
  return <span className={`nd-skeleton ${className}`} style={{ width, height }} aria-hidden="true" />;
}

export function Field({ label, id, children, className = '' }) {
  return (
    <label className={`nd-field ${className}`} htmlFor={id}>
      <span>{label}</span>
      {children}
    </label>
  );
}
