import { Compass, Accessibility, HeartPulse, ShieldCheck, MessageCircleQuestion } from 'lucide-react';
import { categoryColors } from '../../shared/ui/tokens.js';

export const CATEGORY_META = {
  lost: { icon: Compass, color: categoryColors.lost },
  mobility: { icon: Accessibility, color: categoryColors.mobility },
  medical: { icon: HeartPulse, color: categoryColors.medical },
  security: { icon: ShieldCheck, color: categoryColors.security },
  other: { icon: MessageCircleQuestion, color: categoryColors.other },
};
