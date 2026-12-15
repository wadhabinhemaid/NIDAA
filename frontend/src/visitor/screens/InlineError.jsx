import { RotateCcw } from 'lucide-react';
import { ErrorState, GlassSurface } from '../../shared/ui/index.js';
import { errorCopy, errorCode } from '../state/errorCopy.js';
import { useVisitor } from '../state/VisitorContext.jsx';

export default function InlineError({ error, onRetry, context, extraActions = [] }) {
  const { t } = useVisitor();
  const c = errorCopy(error, t, context);
  return (
    <GlassSurface pad="md" variant="strong" className="nd-rise">
      <ErrorState icon={c.icon} tone={c.tone} title={c.title} message={c.msg} code={errorCode(error)}
        actions={[...(onRetry ? [{ label: t('retry'), icon: RotateCcw, onClick: onRetry }] : []), ...extraActions]} />
    </GlassSurface>
  );
}
