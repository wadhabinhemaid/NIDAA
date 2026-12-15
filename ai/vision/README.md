# ai/vision — محرك الموقع البصري (M05)

Owner: Member 05 · Endpoint (owned by M02): `POST /api/v1/location/analyze`

## ما يفعله
صورة و/أو GPS ← كائن `location` حسب العقد v1. يستخدم CLIP مدرّب مسبقاً (بدون تدريب) ويقارن embedding الصورة بصور مرجعية لكل معلم.

| الحالة | status | source | lat/lng |
|---|---|---|---|
| صورة فقط وتطابق ≥ الحد | matched | visual | إحداثيات **المعلم** التقريبية |
| صورة + GPS والمعلم ضمن 2 كم | matched | fused | إحداثيات **المعلم** |
| صورة + GPS لكن يتعارضان أو لا تطابق | unknown | gps | موقع **الزائر** من GPS |
| GPS فقط | unknown | gps | موقع **الزائر** |
| صورة فقط بلا تطابق | unknown | none | null |

لا يُختلق موقع أبداً. درجة التشابه = cosine similarity وليست احتمال ثقة معايراً.

## الإعداد
```
pip install -r ai/vision/requirements.txt
```
1. **الإحداثيات:** راجع كل معلم في `landmarks.json` على OpenStreetMap، اكتب المصدر في `coords_source` واجعل `coords_verified: true`.
2. **الصور المرجعية** (مرخصة أو ملتقطة بإذن): `ai/vision/data/reference/<landmark_id>/*.jpg` — 5–15 صورة لكل معلم بزوايا وإضاءة مختلفة.
3. **صور الاختبار (منفصلة تماماً):** `ai/vision/data/test/<landmark_id>/*.jpg` و `ai/vision/data/test/unknown/*.jpg` لأماكن خارج القائمة.
4. بناء الفهرس:
   ```
   python -m ai.vision.build_index
   ```
   (يرفض أي صورة موجودة في مجلد الاختبار؛ ويرفض الإحداثيات غير الموثقة إلا مع `--allow-unverified` للتطوير.)
5. قياس الدقة واختيار الحد:
   ```
   python -m ai.vision.evaluate
   ```
   ينتج `reports/eval_<UTC>.md` فيه Top-1 والرفض الصحيح والقبول الخاطئ وزمن الاستجابة وجدول الحدود 0.70–0.95. اختر الحد الذي يصفّر القبول الخاطئ تقريباً، وضعه في `NIDAA_VISION_THRESHOLD`.

## للتكامل (M02)
```python
from ai.vision import analyze_location, VisionError

try:
    location = analyze_location(image=image_bytes_or_None, lat=lat, lng=lng)
    return {"ok": True, "data": location, "error": None}
except VisionError as e:          # e.code, e.message, e.http_status (422 / 503)
    return JSONResponse(status_code=e.http_status,
        content={"ok": False, "data": None, "error": {"code": e.code, "message": e.message}})
```
- الدالة متزامنة ومتوافقة مع `backend/analysis.py` (معاملات مسماة، بايتات خام، None للقيم الغائبة).
- **مهم (مهلة 15 ث):** تحميل CLIP ViT-L/14 يستغرق ~16 ث على CPU. استيراد `ai.vision` يبدأ التحميل في الخلفية تلقائياً، فاجعل الخادم يستورده عند الإقلاع (مثلاً `import ai.vision` في lifespan، أو طلب `/api/v1/health` بعد التشغيل). بعدها كل طلب ~2–3 ث. لتعطيل ذلك: `NIDAA_VISION_PRELOAD=false`.
- `PROVIDER_UNAVAILABLE` (503) عند غياب الفهرس أو فشل النموذج.
- **النشر (Docker):** أضف `ai/vision/requirements.txt` (torch CPU + transformers) للصورة، واحفظ `~/.cache/huggingface` في volume دائم حتى لا يُعاد تنزيل النموذج (~1.7 GB) مع كل تشغيل.
- تم التحقق محلياً (2026-12-16) عبر `TestClient` مع `USE_FIXTURES=false`: صورة فقط → matched/visual، صورة + GPS قريب → fused، صورة + GPS بعيد → unknown/gps، GPS فقط → gps. كلها 200.

### البيانات
- الصور من Wikimedia Commons بتراخيص CC/PD؛ المؤلف والترخيص والرابط لكل صورة في `data/SOURCES.csv`.
- صور أعضاء الفريق (`user_*`) لا تُرفع للمستودع (`.gitignore`)، لكن `data/index.npz` الحالي يحتوي embedding لصورة مرجعية واحدة منها (مسجد سيد الشهداء). إعادة بناء الفهرس من المستودع وحده تعطي نتائج أضعف قليلاً لهذا المعلم.
- الإحداثيات من Wikidata (P625) — المصدر مكتوب لكل معلم في `landmarks.json`.

### عنصر candidates (يحتاج موافقة الفريق على العقد)
```json
{"landmark_id": "quba_mosque", "landmark_name": "مسجد قباء", "lat": 24.4393, "lng": 39.6173,
 "similarity": 0.8731, "distance_m": 412}
```
`distance_m` = null عند غياب GPS.

## الإعدادات (env)
| متغير | افتراضي |
|---|---|
| `NIDAA_CLIP_MODEL` | `openai/clip-vit-large-patch14` (أدق من B/32، ~2 ث/صورة على CPU) |
| `NIDAA_VISION_THRESHOLD` | `0.87` (معاير على 10 معالم و50 صورة اختبار — أعد المعايرة مع صور جديدة) |
| `NIDAA_VISION_MIN_MARGIN` | `0` |
| `NIDAA_GPS_RADIUS_M` | `2000` |
| `NIDAA_VISION_TOP_K` | `3` |
| `NIDAA_MAX_IMAGE_BYTES` | `8388608` |

## الاختبارات
```
python -m pytest tests/vision -q
```
الاختبارات تستخدم embedder وهمي (متوسط اللون) وصوراً صناعية — **fixtures للتطوير فقط** تختبر المنطق والعقد، لا الدقة. الدقة الحقيقية من `evaluate`.

## القيود الحالية
- الإحداثيات في `landmarks.json` تقريبية وغير موثقة حتى تراجعها.
- لا توجد صور مرجعية في المستودع بعد.
- الحد 0.82 مبدئي حتى يُعاير على صورك.
- المعالم القريبة جداً (المسجد النبوي والبقيع ~500 م) لا يفصل بينها GPS؛ يعتمد التمييز على الصورة.
