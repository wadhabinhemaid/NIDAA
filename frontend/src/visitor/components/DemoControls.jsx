import { RotateCcw, LayoutGrid } from 'lucide-react';
import { Sheet, PrimaryButton } from '../../shared/ui/index.js';
import { setDemo, resetDemo } from '../demo/settings.js';
import { useDemo } from '../state/useDemo.js';
import { useVisitor } from '../state/VisitorContext.jsx';

function Segmented({ label, value, options, onChange }) {
  return (
    <fieldset className="v-seg">
      <legend className="nd-field__label">{label}</legend>
      <div className="v-seg__row" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.v} type="button" role="radio" aria-checked={value === o.v} className="v-seg__opt" onClick={() => onChange(o.v)}>{o.l}</button>
        ))}
      </div>
    </fieldset>
  );
}

/** Demo-only control panel: scenario + simulated permissions + states gallery. */
export default function DemoControls({ open, onClose }) {
  const { t, go, resetDraft } = useVisitor();
  const s = useDemo();
  const perm = ['simulated', 'device', 'denied'].map((v) => ({ v, l: t(`p_${v}`) }));
  return (
    <Sheet open={open} onClose={onClose} labelledBy="demo-title" wide>
      <div className="v-stack">
        <div>
          <h2 id="demo-title" className="v-sheet-title">{t('demoControls')}</h2>
          <p className="nd-help" style={{ marginTop: 4 }}>{t('demoControlsSub')}</p>
        </div>
        <Segmented label={t('scenario')} value={s.scenario} onChange={(v) => setDemo({ scenario: v })}
          options={['auto', 'unknown', 'unavailable', 'network', 'slow'].map((v) => ({ v, l: t(`sc_${v}`) }))} />
        <Segmented label={t('perm_mic')} value={s.mic} onChange={(v) => setDemo({ mic: v })} options={perm} />
        <Segmented label={t('perm_camera')} value={s.camera} onChange={(v) => setDemo({ camera: v })} options={perm} />
        <Segmented label={t('perm_gps')} value={s.gps} onChange={(v) => setDemo({ gps: v })} options={perm} />
        <div className="v-actions">
          <PrimaryButton icon={LayoutGrid} onClick={() => { onClose(); go('states'); }}>{t('statesGallery')}</PrimaryButton>
          <PrimaryButton variant="glass" icon={RotateCcw} onClick={() => { resetDemo(); resetDraft(); onClose(); go('home'); }}>{t('resetDemo')}</PrimaryButton>
        </div>
      </div>
    </Sheet>
  );
}
