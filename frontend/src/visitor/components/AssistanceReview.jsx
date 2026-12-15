import { useState } from 'react';
import { Pencil, MapPin, MapPinOff, Phone, Info, Languages } from 'lucide-react';
import { GlassSurface as GlassCard, PrimaryButton, NidaaOrb, stagger } from '../../shared/ui/index.js';
import { isDemo } from '../services/index.js';
import { CATEGORY_META } from './categoryMeta.js';
import { LANGUAGES } from '../../shared/ui/LanguageSelector.jsx';
import { useVisitor } from '../state/VisitorContext.jsx';

/**
 * Presents the AI analysis exactly as returned. Unknown enum values are shown
 * verbatim rather than mapped to a guess.
 */
export default function AssistanceReview({ assistance, location, imageUrl, onEdit, onAddLocation, editing, onSaveEdit, onCancelEdit, reanalyzing }) {
  const { t } = useVisitor();
  const [text, setText] = useState(assistance.original_text || '');
  const cat = CATEGORY_META[assistance.category] || CATEGORY_META.other;
  const CatIcon = cat.icon;
  const catLabel = CATEGORY_META[assistance.category] ? t(`cat_${assistance.category}`) : String(assistance.category ?? '—');
  const showPriority = assistance.priority && assistance.priority !== 'normal';
  const srcLang = LANGUAGES.find((l) => l.code === assistance.language);
  const urgent = assistance.priority === 'urgent' || ['medical', 'security'].includes(assistance.category);

  return (
    <div className="v-stack">
      {urgent && (
        <div className="v-banner" role="note">
          <Phone size={20} aria-hidden="true" />
          <span>{t('urgentNote')}</span>
          <PrimaryButton variant="danger" size="sm" href="tel:911" icon={Phone}>911</PrimaryButton>
        </div>
      )}

      <GlassCard pad="lg" variant="strong" className="v-review__main nd-rise" style={stagger(1)}>
        <div className="v-block">
          <div className="v-row" style={{ justifyContent: 'space-between' }}>
            <span className="v-eyebrow">{t('yourRequest')}</span>
            {srcLang && <span className="nd-pill" lang={srcLang.code}><Languages size={14} aria-hidden="true" />{srcLang.native}</span>}
          </div>
          {editing ? (
            <div className="nd-field">
              <label className="nd-field__label" htmlFor="edit-req">{t('transcriptLabel')}</label>
              <textarea id="edit-req" className="nd-textarea" value={text} onChange={(e) => setText(e.target.value)} dir="auto" />
              <div className="v-row">
                <PrimaryButton size="sm" loading={reanalyzing} disabled={!text.trim()} onClick={() => onSaveEdit(text.trim())}>{t('analyze')}</PrimaryButton>
                <PrimaryButton size="sm" variant="ghost" onClick={onCancelEdit} disabled={reanalyzing}>{t('cancel')}</PrimaryButton>
              </div>
            </div>
          ) : (
            <>
              <p className="v-quote" dir="auto">“{assistance.original_text}”</p>
              <div><PrimaryButton variant="ghost" size="sm" icon={Pencil} onClick={onEdit}>{t('editRequest')}</PrimaryButton></div>
            </>
          )}
        </div>

        {assistance.arabic_text && assistance.language !== 'ar' && (
          <div className="v-block">
            <span className="v-eyebrow">{t('arabicTranslation')}</span>
            <p className="v-arabic" lang="ar" dir="rtl">{assistance.arabic_text}</p>
          </div>
        )}

        <div className="v-block">
          <span className="v-eyebrow">{t('category')}</span>
          <div className="v-chips">
            <span className="v-cat"><span className="v-cat__ic" style={{ background: cat.color }}><CatIcon size={16} aria-hidden="true" /></span>{catLabel}</span>
            {showPriority && (
              <span className={`nd-pill ${assistance.priority === 'urgent' ? 'nd-pill--danger' : 'nd-pill--gold'}`}>
                {t('priority')}: {['high', 'urgent'].includes(assistance.priority) ? t(`pri_${assistance.priority}`) : String(assistance.priority)}
              </span>
            )}
          </div>
          {assistance.needs_review && <p className="nd-help" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Info size={14} aria-hidden="true" />{t('needsReview')}</p>}
        </div>

        <div className="v-block">
          <span className="v-eyebrow">{t('location')}</span>
          <div className="v-locrow">
            {imageUrl ? <img src={imageUrl} alt={t('photo')} /> : (
              <span className="v-gps__icon" aria-hidden="true">{location ? <MapPin size={20} /> : <MapPinOff size={20} />}</span>
            )}
            <div className="v-locrow__text">
              <p className="v-locrow__name">{location ? location.name : t('noLocation')}</p>
              {location && <p className="nd-help">{t(location.kind === 'manual' ? 'source_manual' : location.kind === 'gps' ? 'source_gps' : 'locApprox')}</p>}
            </div>
            <PrimaryButton variant="ghost" size="sm" onClick={onAddLocation}>{location ? t('edit') : t('addLocation')}</PrimaryButton>
          </div>
        </div>
      </GlassCard>

      {assistance.reply && (
        <GlassCard pad="md" variant="dark" className="v-reply nd-rise" style={stagger(2)}>
          <NidaaOrb state="idle" size={40} label="" />
          <div>
            <span className="v-eyebrow v-eyebrow--light">{t('nidaaReply')}{isDemo ? ` · ${t('demoBadge')}` : ''}</span>
            <p dir="auto" style={{ marginTop: 4 }}>{assistance.reply}</p>
          </div>
        </GlassCard>
      )}
    </div>
  );
}
