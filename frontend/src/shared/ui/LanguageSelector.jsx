import { Check } from 'lucide-react';

export const LANGUAGES = [
  { code: 'ar', native: 'العربية', english: 'Arabic', dir: 'rtl', short: 'ع' },
  { code: 'en', native: 'English', english: 'English', dir: 'ltr', short: 'EN' },
  { code: 'tr', native: 'Türkçe', english: 'Turkish', dir: 'ltr', short: 'TR' },
  { code: 'id', native: 'Bahasa Indonesia', english: 'Indonesian', dir: 'ltr', short: 'ID' },
  { code: 'ms', native: 'Bahasa Melayu', english: 'Malay', dir: 'ltr', short: 'MS' },
  { code: 'ur', native: 'اردو', english: 'Urdu', dir: 'rtl', short: 'UR' },
  { code: 'bn', native: 'বাংলা', english: 'Bengali', dir: 'ltr', short: 'BN' },
  { code: 'fil', native: 'Filipino', english: 'Filipino', dir: 'ltr', short: 'FIL' },
  { code: 'pa-Arab-PK', native: 'پنجابی', english: 'Punjabi (Pakistan)', dir: 'rtl', short: 'PA' },
];

/**
 * variant 'list'   — large cards (language screen)
 * variant 'inline' — compact segmented chips (headers)
 */
export default function LanguageSelector({ value, onChange, variant = 'list', label = 'Language' }) {
  const onKey = (e) => {
    const i = LANGUAGES.findIndex((l) => l.code === value);
    const fwd = ['ArrowDown', 'ArrowRight'].includes(e.key);
    const back = ['ArrowUp', 'ArrowLeft'].includes(e.key);
    if (!fwd && !back) return;
    e.preventDefault();
    const n = LANGUAGES[(i + (fwd ? 1 : -1) + LANGUAGES.length) % LANGUAGES.length];
    onChange(n.code);
    e.currentTarget.querySelector(`[data-code="${n.code}"]`)?.focus();
  };

  if (variant === 'inline') {
    return (
      <div className="nd-lang nd-lang--inline nd-glass" role="radiogroup" aria-label={label} onKeyDown={onKey}>
        {LANGUAGES.map((l) => (
          <button key={l.code} data-code={l.code} type="button" role="radio" aria-checked={value === l.code}
            tabIndex={value === l.code ? 0 : -1} className="nd-lang__chip" lang={l.code}
            aria-label={l.native} onClick={() => onChange(l.code)}>
            {l.short}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="nd-lang" role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {LANGUAGES.map((l, i) => (
        <button key={l.code} data-code={l.code} type="button" role="radio" aria-checked={value === l.code}
          tabIndex={value === l.code || (!value && i === 0) ? 0 : -1}
          className="nd-lang__opt" lang={l.code} dir={l.dir} onClick={() => onChange(l.code)}
          style={{ animationDelay: `${i * 70}ms` }}>
          <span>
            <span className="nd-lang__native" style={{ display: 'block' }}>{l.native}</span>
            {l.native !== l.english && <span dir="ltr" lang="en" className="nd-lang__en">{l.english}</span>}
          </span>
          <span className="nd-lang__tick" aria-hidden="true">{value === l.code && <Check size={18} strokeWidth={3} />}</span>
        </button>
      ))}
    </div>
  );
}
