import additional from '../i18n/additional.json';
/** Demonstration content (labelled "Demo" wherever it appears). Not produced by AI. */
export const DEMO_TRANSCRIPTS = {
  ...Object.fromEntries(Object.entries(additional).map(([lang, copy]) => [lang, copy.q1t])),
  ar: 'أنا تائه ولا أجد طريق العودة إلى الفندق، كنت مع مجموعتي قرب المسجد',
  en: 'I am lost and cannot find my way back to the hotel. I was with my group near the mosque.',
  tr: 'Kayboldum, otelime dönüş yolunu bulamıyorum. Camiye yakın grubumla birlikteydim.',
};

export const DEMO_RULES = [
  { cat: 'medical', pri: 'urgent', route: 'medical_support', re: /(chest|breath|faint|bleed|unconscious|ألم في الصدر|صدر|تنفس|إغماء|نزيف|göğüs|nefes|bayıl|kanama)/i },
  { cat: 'medical', pri: 'high', route: 'medical_support', re: /(sick|dizzy|heat|doctor|medic|مريض|دوخة|طبيب|إسعاف|hasta|baş dönmesi|doktor|sıcak)/i },
  { cat: 'mobility', pri: 'normal', route: 'mobility_support', re: /(wheelchair|walk|elderly|كرسي|مشي|المشي|كبير السن|tekerlekli|yürü|yaşlı)/i },
  { cat: 'security', pri: 'high', route: 'security_support', re: /(stolen|theft|wallet|bag|سرق|محفظ|حقيب|çalındı|hırsız|cüzdan|çanta)/i },
  { cat: 'lost', pri: 'normal', route: 'visitor_support', re: /(lost|hotel|group|can.?t find|تائه|ضائع|فندق|مجموعت|الحملة|kayboldum|kayıp|otel|grup)/i },
];

export const DEMO_ARABIC = {
  lost: 'أنا تائه ولا أجد طريق العودة إلى الفندق',
  mobility: 'أحتاج إلى كرسي متحرك للمساعدة في التنقل',
  medical: 'أحتاج إلى مساعدة طبية',
  security: 'سُرقت حقيبتي وأحتاج إلى مساعدة أمنية',
  other: 'أحتاج إلى مساعدة',
};

// Emergency wording mirrors the team's ai/nlp/data/emergency_guidance.json (version 2026-12-15).
export const EMERGENCY_MESSAGE = {
  ar: 'إذا كان هناك خطر على الحياة فاتصل الآن بالرقم 911 أو بالإسعاف 997، واطلب المساعدة من أقرب موظف أو رجل أمن.',
  en: "If anyone's life may be in danger, call 911 or the ambulance on 997 now, and ask the nearest staff member or security officer for help.",
  tr: "Hayati tehlike varsa hemen 911'i veya ambulans için 997'yi arayın ve en yakın görevliden ya da güvenlik görevlisinden yardım isteyin.",
};

export const DEMO_REPLIES = {
  lost: { ar: 'لا تقلق، نحن هنا لمساعدتك. ابقَ قرب معلم واضح، وسنرسل طلبك إلى فريق مساعدة الزوار.', en: 'Please stay calm — help is on its way. Stay near a clear landmark while we send your request to the visitor support team.', tr: 'Lütfen sakin olun. Belirgin bir noktanın yakınında kalın; talebinizi ziyaretçi destek ekibine iletiyoruz.' },
  mobility: { ar: 'سنطلب لك مساعدة في التنقل. انتظر في مكان آمن ومظلل إن أمكن.', en: 'We will request mobility assistance for you. Please wait somewhere safe and shaded if you can.', tr: 'Sizin için hareket desteği isteyeceğiz. Mümkünse güvenli ve gölgeli bir yerde bekleyin.' },
  medical: { ar: 'إذا كانت الحالة مهددة للحياة فاتصل الآن بالرقم 911 أو بالإسعاف 997. سنجهز بلاغاً لفريق الدعم الطبي.', en: 'If this may be life-threatening, call 911 or 997 now. We will prepare a report for the medical support team.', tr: "Hayati tehlike varsa hemen 911'i veya 997'yi arayın. Tıbbi destek ekibi için bir bildirim hazırlayacağız." },
  security: { ar: 'نأسف لما حدث. سنجهز بلاغاً لفريق الأمن. إذا كنت في خطر فاتصل بالرقم 911.', en: 'We are sorry this happened. We will prepare a report for the security team. If you are in danger, call 911.', tr: "Yaşadığınız için üzgünüz. Güvenlik ekibi için bir bildirim hazırlayacağız. Tehlikedeyseniz 911'i arayın." },
  other: { ar: 'شكراً لك. سيراجع أحد الموظفين طلبك ويوجهه إلى الفريق المناسب.', en: 'Thank you. A staff member will review your request and route it to the right team.', tr: 'Teşekkürler. Bir görevli talebinizi inceleyip doğru ekibe yönlendirecek.' },
};
