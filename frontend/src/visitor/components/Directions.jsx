import { useState } from 'react';
import { Footprints, Navigation } from 'lucide-react';
import { useVisitor } from '../state/VisitorContext.jsx';

const gate = 'باب مكة 37، المسجد النبوي، المدينة المنورة، السعودية';

export function walkingUrl(place) {
  const query = new URLSearchParams({ api: '1', destination: place.trim(), travelmode: 'walking' });
  return 'https://www.google.com/maps/dir/?' + query;
}

export default function Directions({ expanded = false }) {
  const { t } = useVisitor();
  const [custom, setCustom] = useState(false);
  const [place, setPlace] = useState('');
  const target = custom ? place.trim() : gate;
  return (
    <details className="v-directions" open={expanded}>
      <summary><Navigation size={19} aria-hidden="true" /> {t('directions')}</summary>
      <div className="v-stack" style={{ gap: 12 }}>
        <select className="nd-input" aria-label={t('destination')} value={custom ? 'other' : 'rawda'}
          onChange={e => setCustom(e.target.value === 'other')}>
          <option value="rawda">{t('womenRawda')}</option>
          <option value="other">{t('otherPlace')}</option>
        </select>
        {custom ? <input className="nd-input" dir="auto" aria-label={t('destination')}
          placeholder={t('destination')} maxLength={180} value={place} onChange={e => setPlace(e.target.value)} />
          : <div>
              <strong>{t('gate37')}</strong>
              <p className="nd-help">{t('rawdaNote')}</p>
              <a href="https://www.spa.gov.sa/en/N2459246" target="_blank" rel="noopener noreferrer">{t('gateSource')}</a>
            </div>}
        {target && <a className="v-directions__walk" href={walkingUrl(target)} target="_blank" rel="noopener noreferrer">
          <Footprints size={20} aria-hidden="true" /> {t('startWalk')}
        </a>}
      </div>
    </details>
  );
}
