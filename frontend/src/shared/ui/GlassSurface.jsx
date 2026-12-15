/** Frosted Liquid-Glass surface. variant: default | strong | dark | tinted. pad: none | md | lg */
export default function GlassSurface({ as: Tag = 'div', variant = 'default', pad = 'md', interactive = false, className = '', children, ...rest }) {
  const cls = ['nd-glass', variant !== 'default' && `nd-glass--${variant}`, pad === 'md' && 'nd-glass--pad', pad === 'lg' && 'nd-glass--pad-lg', interactive && 'nd-glass--interactive', className].filter(Boolean).join(' ');
  return <Tag className={cls} {...rest}>{children}</Tag>;
}
