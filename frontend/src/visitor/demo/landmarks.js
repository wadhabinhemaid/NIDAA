/**
 * Landmark reference list copied from the team repository: ai/vision/landmarks.json
 * (WGS84, Wikidata P625, all coords_verified=true). Used by the demo service and the
 * schematic map's reference layer. The real recognition happens in M05's ai.vision engine.
 */
export const LANDMARKS = [
  { id: "masjid_nabawi", name_en: "Al-Masjid an-Nabawi", name_ar: "المسجد النبوي", lat: 24.468333, lng: 39.610833 },
  { id: "quba_mosque", name_en: "Quba Mosque", name_ar: "مسجد قباء", lat: 24.439167, lng: 39.617222 },
  { id: "qiblatayn_mosque", name_en: "Masjid al-Qiblatayn", name_ar: "مسجد القبلتين", lat: 24.4841, lng: 39.5789 },
  { id: "mount_uhud", name_en: "Mount Uhud", name_ar: "جبل أحد", lat: 24.510278, lng: 39.613889 },
  { id: "baqi_cemetery", name_en: "Al-Baqi Cemetery", name_ar: "بقيع الغرقد", lat: 24.466944, lng: 39.616389 },
  { id: "miqat_mosque", name_en: "Miqat Mosque (Dhul Hulaifah)", name_ar: "مسجد الميقات (ذو الحليفة)", lat: 24.413611, lng: 39.542778 },
  { id: "sayyid_shuhada_mosque", name_en: "Sayyid al-Shuhada Mosque", name_ar: "مسجد سيد الشهداء", lat: 24.503517, lng: 39.612717 },
  { id: "ghamama_mosque", name_en: "Al-Ghamama Mosque", name_ar: "مسجد الغمامة", lat: 24.465833, lng: 39.606944 },
  { id: "seven_mosques", name_en: "The Seven Mosques", name_ar: "المساجد السبعة (الخندق)", lat: 24.476747, lng: 39.595808 },
  { id: "jumuah_mosque", name_en: "Al-Jumu'ah Mosque", name_ar: "مسجد الجمعة", lat: 24.445494, lng: 39.615217 },
];
export const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);
export const landmarkName = (l, lang) => (l ? (lang === 'ar' ? l.name_ar : l.name_en) : '');
