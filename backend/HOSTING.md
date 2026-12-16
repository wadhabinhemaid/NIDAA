# تشغيل خادم نداء بحاوية Docker

## تجربة محلية على Windows

شغّل Docker Desktop بوضع Linux ثم نفّذ من جذر المشروع في PowerShell. ينشئ المثال ملف رمز الموظف مرة واحدة خارج المشروع ويشغل محركات تجريبية.

```powershell
$env:NIDAA_STAFF_FILE = Join-Path $env:LOCALAPPDATA 'NIDAA\secrets\staff.txt'
if (!(Test-Path $env:NIDAA_STAFF_FILE)) {
    $dir = Split-Path $env:NIDAA_STAFF_FILE
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    icacls $dir /inheritance:r /grant:r "*${sid}:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F"
    if ($LASTEXITCODE) { throw 'Could not restrict secret directory' }
    [IO.File]::WriteAllText($env:NIDAA_STAFF_FILE, [guid]::NewGuid().ToString('N'))
}
$env:USE_FIXTURES = 'true'
docker compose up --build -d --wait
Invoke-RestMethod http://127.0.0.1:8010/api/v1/health
```

افتح [اللوحة](http://127.0.0.1:8010/operations/) أو [التوثيق المحلي](http://127.0.0.1:8010/docs). انسخ رمز الموظف من الملف المحلي المحدد أعلاه إلى شاشة الدخول فقط. لا تشاركه ولا تضعه في الكود. لإيقاف الحاوية مع الاحتفاظ ببياناتها نفّذ `docker compose down` من نفس الجلسة. حذف وحدة التخزين يحذف بياناتها.

## عند اختيار مضيف يدعم Docker

- ابنِ Dockerfile من جذر المشروع، وشغّل نسخة واحدة. المنفذ الافتراضي 8000 ويقبل متغير PORT. ملف Compose يربط الخدمة بالجهاز المحلي فقط.
- اربط قرصاً دائماً قابلاً للكتابة للمستخدم 10001 بالمسار /data قبل أول تشغيل. قاعدة التشغيل /data/nidaa.db والتجربة /data/nidaa.db.fixture.db. احتفظ بنسخ احتياطية مستقلة.
- اضبط STAFF_TOKEN عشوائياً في مخزن أسرار المضيف، بطول 32 محرفاً على الأقل، أو مرر مسار ملف عبر STAFF_TOKEN_FILE. لا تجمع بينهما. لا ترفع ملف .env أو تضع مفاتيح في متغيرات VITE. استخدم حسابات موظفين فردية قبل التعامل مع بيانات حقيقية.
- اضبط NIDAA_MODE=production وUSE_FIXTURES=false للتشغيل الفعلي. تأكد من إضافة متطلبات محركات الفريق وأوزانها عند تسليمها. Docker يبني لوحة العمليات وواجهة الزائر من المصدر، ويضم CLIP افتراضياً (راجع docs/DEPLOYMENT_GUIDE.md).
- إعداد render.yaml يخص عرضاً مؤقتاً فقط. يستخدم NIDAA_MODE=demo وبيانات وهمية وتخزيناً مؤقتاً. لا تستخدمه للبلاغات الحقيقية. عطّلنا صفحات التوثيق في الوضعين السحابيين. يجب أن ترسل طلبات الكتابة Content-Length ولا تتجاوز 11 MiB.
- فعّل HTTPS وحدود حجم الطلبات لدى المضيف قبل إتاحة الخدمة للعامة. استخدم /api/v1/health لفحص الخدمة، وراجع حقلي language وvision لأن نجاح الفحص وحده لا يعني جاهزية المحركات.
- جرّب إنشاء بلاغ وهمي، وإعادة إنشاء الحاوية بنفس القرص، ومتابعة البلاغ بالرمز الخاص، ثم اختبر الواجهات والمحركات الفعلية وفق [دليل التكامل](INTEGRATION.md).
