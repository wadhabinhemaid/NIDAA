// DEV ONLY: send one sample report to the DEV MOCK BACKEND so a "new report arrives" moment can be
// shown without the visitor app. With M02's real backend, create reports from the visitor app instead
// (the real POST /reports takes multipart/form-data and runs the AI engines).
//
//   node dev/post-sample-report.mjs            -> urgent medical report, visitor GPS
//   node dev/post-sample-report.mjs landmark   -> high lost report at an approximate landmark
//   node dev/post-sample-report.mjs unknown    -> normal mobility report, location unknown
//
// The visitor tracking_token in the response is deliberately NOT printed.
const base = process.env.MOCK_URL || 'http://localhost:8000';
const kind = process.argv[2] || 'gps';

const SAMPLES = {
  gps: {
    assistance: {
      original_text: 'Annem bayıldı, lütfen yardım edin', language: 'tr', arabic_text: 'أمي أُغمي عليها، أرجو المساعدة',
      category: 'medical', priority: 'urgent', route: 'medical_support',
      reply: 'Personel bilgilendirildi. Acil durumda resmi acil servislere başvurun.', needs_review: true,
    },
    location: { status: 'unknown', landmark_id: null, landmark_name: null, lat: 24.4681, lng: 39.6125, similarity: null, source: 'gps', candidates: [] },
  },
  landmark: {
    assistance: {
      original_text: 'I lost my group near the big gate', language: 'en', arabic_text: 'فقدت مجموعتي قرب البوابة الكبيرة',
      category: 'lost', priority: 'high', route: 'visitor_support', reply: 'Stay where you are; staff have been notified.', needs_review: false,
    },
    location: { status: 'matched', landmark_id: 'masjid_nabawi', landmark_name: 'Al-Masjid an-Nabawi', lat: 24.4672, lng: 39.6111, similarity: 0.78, source: 'visual', candidates: [] },
  },
  unknown: {
    assistance: {
      original_text: 'أحتاج مساعدة في حمل الأمتعة', language: 'ar', arabic_text: 'أحتاج مساعدة في حمل الأمتعة',
      category: 'mobility', priority: 'normal', route: 'mobility_support', reply: 'سيتواصل معك فريق الدعم.', needs_review: false,
    },
    location: { status: 'unknown', landmark_id: null, landmark_name: null, lat: null, lng: null, similarity: null, source: 'none', candidates: [] },
  },
};

const body = SAMPLES[kind];
if (!body) {
  console.error(`Unknown sample "${kind}". Use: gps | landmark | unknown`);
  process.exit(1);
}
const res = await fetch(`${base}/api/v1/reports`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const json = await res.json();
console.log(`[DEV MOCK] POST /reports -> ${res.status}; id ${json.data?.id ?? '(none)'}`);
