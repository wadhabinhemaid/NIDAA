import NidaaOrb from './NidaaOrb.jsx';

/** Calm loading state with the orb; message is announced politely. */
export default function LoadingState({ title, message, orbState = 'processing', size = 168, analyser }) {
  return (
    <div className="nd-state" role="status" aria-live="polite">
      {orbState && <><NidaaOrb state={orbState} size={size} label={title} analyser={analyser} /><div style={{ height: 8 }} /></>}
      {title && <p className="nd-state__title">{title}</p>}
      {message && <p className="nd-state__msg">{message}</p>}
    </div>
  );
}

export function Skeleton({ width = '100%', height = 16, style }) {
  return <div className="nd-skeleton" style={{ width, height, ...style }} aria-hidden="true" />;
}
