/**
 * NIDAA logo lockup. The mark is an SVG re-drawing of the team's logo
 * (location pin + mosque silhouette + signal arcs). Drop the official
 * vector into /public/brand/nidaa-mark.svg to replace it everywhere.
 */
export default function Logo({ size = 34, showWord = true, className = '' }) {
  return (
    <span className={`nd-logo ${className}`} aria-label="NIDAA | نداء" role="img">
      <img className="nd-logo__mark" src={`${import.meta.env.BASE_URL}brand/nidaa-mark.svg`} alt="" style={{ height: size }} />
      {showWord && (
        <span className="nd-logo__word" aria-hidden="true">
          <span>NIDAA</span><span className="nd-logo__sep" /><span className="nd-logo__ar">نداء</span>
        </span>
      )}
    </span>
  );
}
