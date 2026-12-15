# نِداء | NIDAA

خادم المرحلة الأولى للتطوير المحلي. جرّب ببيانات وهمية فقط. لا يرسل بلاغات إلى جهات الطوارئ.

راجع [تشغيل Docker والتخزين الدائم](backend/HOSTING.md) و[اختبار التكامل](backend/INTEGRATION.md).

## التشغيل على Windows

من جذر المشروع، بعد الاستنساخ أنشئ البيئة مرة واحدة. النسخة المختبرة Python 3.12.14.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
```

لتشغيل التجربة المحلية في كل مرة

```powershell
.\.venv\Scripts\python.exe -m backend.demo
```

افتح http://127.0.0.1:8000/docs واضغط Try it out ثم Execute. أوقف الخادم عبر Ctrl+C.
يظهر رمز موظف تجريبي مؤقت في الطرفية. لا تشاركه ولا تضعه في كود الواجهة.
يستخدم وضع التجربة قاعدة مستقلة بلاحقة .fixture.db ويرسل X-NIDAA-Mode: fixture.
التصنيف ثابت للتجربة والصورة لا تُطابق أي معلم. لا يوجد استدلال فعلي في هذا الوضع.

## تجربة بلاغ

كل المسارات تحت /api/v1. راجع [العقد المقترح](contracts/openapi.yaml) و[العينات](contracts/fixtures) و[المخططات](contracts/schemas).

1. GET /health يعرض وضع المحركات واتصال SQLite. loaded يعني أن الدالة متاحة للاستيراد فقط.
2. POST /assistance/analyze يستقبل language=tr وtext=Kayboldum أو audio بدل النص.
3. POST /location/analyze يستقبل image أو lat وlng معاً بعد الإذن. يبقى المعلم unknown عند تقديم GPS فقط.
4. بعد تأكيد الزائر أرسل POST /reports بنفس حقول المساعدة والموقع الاختياري بصيغة multipart/form-data. يعيد الخادم التحليل. احفظ data.id وdata.tracking_token من استجابة 201.
5. في Authorize أدخل رمز المتابعة وحده لتجربة GET /reports/{id}. في طلبات HTTP استخدم Authorization: Bearer TOKEN.
6. سجّل الخروج من Authorize وأدخل رمز الموظف لتجربة GET /reports ثم PATCH /reports/{id}/status بجسم JSON مثل {"status":"assigned"}. أعد قراءة البلاغ برمز الزائر.
7. حالات البلاغ المتاحة هي new وassigned وin_progress وresolved.

## التكامل المقترح للمراجعة مع الفريق

- M01 يصدّر ai.nlp.analyze_assistance(language, text, audio).
- M05 يصدّر ai.vision.analyze_location(image, lat, lng).
- الدوال تستقبل معاملات مسماة وملفات bytes أو None وتعيد dict مطابقاً للمخطط خلال 15 ثانية. الصور JPEG/PNG حتى 12 ميغابكسل والصوت PCM WAV حتى 60 ثانية، والحد لكل ملف 5 MiB. لا يحفظ الخادم الملفات الخام.
- M03 وM04 يستخدمان frontend/src/visitor وfrontend/src/operations والمكونات في frontend/src/shared/ui. استخدما proxy لمسار /api نحو الخادم المحلي أثناء التطوير.
- للتشغيل دون عينات انسخ .env.example إلى .env واضبط STAFF_TOKEN عشوائياً على الخادم وDB_PATH خارج المجلد المتزامن، ثم شغّل الأمر التالي. ترجع الطلبات المعتمدة على محرك غائب 503. قبل النشر يلزم ضبط HTTPS وحدود الطلبات والتخزين الدائم وإدارة حسابات الموظفين.

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app
```

## التحقق

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

نجحت 8 حالات محلياً على Windows باستخدام بيانات اختبار، تشمل دورة البلاغ والصلاحيات والتحقق من المدخلات وتعطل المحرك وتطابق OpenAPI. لم تُختبر محركات حقيقية أو واجهات الفريق بعد.
بعد الاتفاق على تغييرات العقد أعد توليده بأمر `.\.venv\Scripts\python.exe -m backend.export` ثم أعد الاختبارات.
