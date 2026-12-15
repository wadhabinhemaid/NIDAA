import { useMagnetic } from './motion.js';

/**
 * Button with spring press + magnetic hover. variant: primary | glass | ghost | danger | gold.
 * size: sm | md | lg. Pass `href` for links (tel: etc.).
 */
export default function PrimaryButton({ variant = 'primary', size = 'md', block = false, icon: Icon, iconEnd: IconEnd, loading = false, iconOnly = false, magnetic, href, className = '', children, disabled, ...rest }) {
  const mag = useMagnetic(magnetic ?? (variant === 'primary' || variant === 'gold' ? 0.18 : 0));
  const cls = ['nd-btn', `nd-btn--${variant}`, size !== 'md' && `nd-btn--${size}`, block && 'nd-btn--block', iconOnly && 'nd-btn--icon', className].filter(Boolean).join(' ');
  const content = (
    <>
      {(variant === 'primary' || variant === 'gold') && <span className="nd-btn__shine" aria-hidden="true" />}
      {loading ? <span className="nd-btn__spinner" aria-hidden="true" /> : Icon && <Icon size={size === 'lg' ? 22 : 20} strokeWidth={2} aria-hidden="true" />}
      {children && <span className="nd-btn__label">{children}</span>}
      {IconEnd && !loading && <IconEnd size={20} strokeWidth={2} aria-hidden="true" className="nd-flip-rtl" />}
    </>
  );
  if (href) return <a ref={mag} className={cls} href={href} {...rest}>{content}</a>;
  return <button ref={mag} type="button" className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>{content}</button>;
}
