# نشر موقع لؤي على Coolify — ثلاث حاويات Docker مستقلة

> **النطاق:** تجهيز نشر المشروع الحالي (الموقع العام + لوحة التحكم + NestJS API) باستخدام **ثلاثة Dockerfiles فقط**. قاعدة MongoDB وخدمة Cloudflare R2 تعملان خارجيًا. **لا حاجة إلى Docker Compose، ولا تنشئ هذه الملفات قاعدة بيانات أو مخزن وسائط محليًا.** لم يتم النشر على خادم حقيقي أو تغيير DNS.

## 1. ما الذي أُضيف؟

| التطبيق | Dockerfile | Build context / Base Directory | المنفذ الداخلي | Healthcheck |
|---|---|---|---|---|
| Public web (React/Vite) | `Dockerfile` | `/` (جذر المستودع) | `80` | `GET /health` |
| Admin panel (React/Vite) | `apps/admin/Dockerfile` | `/` (جذر المستودع) | `80` | `GET /health` |
| API (NestJS/Mongoose) | `apps/api/Dockerfile` | `/` (جذر المستودع) | `3000` | `GET /api/v1/health` افتراضيًا |

كل Dockerfile يستخدم **multi-stage build**. الواجهتان تُبنيان بـ `npm ci` ثم `npm run build` وتُقدمان من `nginx:stable-alpine`، والخادم يعمل بنسخة Node 22 إنتاجية ومستخدم غير root. تم تثبيت **curl في مرحلة runtime لكل صورة**، وتعريف `HEALTHCHECK` حقيقي داخل كل Dockerfile. Nginx يقدم `/health` بترميز 200، أما API فيستدعي المسار الموجود فعلاً في المشروع ويتحقق أيضًا من اتصال MongoDB.

الإعدادان `deploy/nginx/web.conf` و`deploy/nginx/admin.conf` يقدمان ملفات الإنتاج فقط؛ لا تستخدم `vite dev` في الإنتاج. لا يوجد ملف Compose في هذه الحزمة.

## 2. إنشاء ثلاثة Applications مستقلة داخل Coolify

أنشئ **ثلاثة Applications** من **نفس المستودع والفرع** (واحدة لكل خدمة)، اختر Build strategy = **Dockerfile** ثم طبّق إعدادات الجدول أعلاه:

1. **Base Directory** = `/` لكل خدمة **دائمًا**؛ السبب أن تعليمات `COPY` في Dockerfiles تعتمد على جذر المستودع، وحتى Admin وAPI تحتاجان ملفات من الجذر.
2. **Dockerfile Location** = `/Dockerfile` للموقع، `/apps/admin/Dockerfile` للإدارة، `/apps/api/Dockerfile` للـ API.
3. **Ports Exposes** = `80` للموقع والإدارة و`3000` للـ API. لا تستخدم منافذ Vite `5173` أو `5174` في الإنتاج.
4. اربط ثلاث نطاقات HTTPS فعلية من نفس نطاق الجذر، مثل `https://www.example.com`، `https://admin.example.com`، `https://api.example.com` (أمثلة فقط **وليست نطاقات معتمدة**). اربط كل نطاق بالتطبيق الصحيح عبر Coolify/Traefik.
5. تأكد أن Cloudflare R2 ومُضيف MongoDB الخارجيين قابلان للوصول من خادم Coolify، وأن MongoDB يسمح لاتصالات الخادم عبر TLS مع قواعد جدار ناري محددة.
6. كل خدمة تُبنى وتُنشر منفصلة؛ لا Docker Compose ولا قاعدة بيانات أو bucket ضمن Docker.

**مهم:** لا تختَر Base Directory = `/apps/admin` أو `/apps/api`؛ سيؤدي ذلك إلى فشل `COPY` في Dockerfile. حدّد موقع Dockerfile مستقلاً عن Base Directory.

## 3. متغيرات بناء React (Build-time — ليست Runtime)

هذه القيم عامة في JavaScript النهائي؛ اضبطها في بيئة تطبيق Coolify مع تفعيل توافرها **أثناء البناء**، وتأكد أن `ARG` المعلن في Dockerfile يتسلم القيمة. عند تغيير أي منها **يجب إعادة بناء الصورة** وليس مجرد Restart.

**تطبيق الموقع العام:**

```dotenv
VITE_PUBLIC_API_BASE_URL=https://api.example.com/api/v1
VITE_MEDIA_ORIGIN=https://media.example.com
```

**تطبيق لوحة التحكم:**

```dotenv
VITE_ADMIN_API_BASE_URL=https://api.example.com/api/v1
VITE_PUBLIC_SITE_URL=https://www.example.com
```

- استبدل النطاقات التجريبية بنطاقاتك المعتمدة. `VITE_MEDIA_ORIGIN` هو **origin** القراءة العام لصور R2، وليس S3 API endpoint؛ استخدم رابط CDN HTTPS.
- ملفات Dockerfile ترفض البناء إذا غابت روابط HTTPS المطلوبة، لتجنب تضمين `http://localhost:3000` داخل الحزم المنشورة.
- لا تضع `MONGODB_URI` أو `SESSION_SECRET` أو مفاتيح R2 في أي متغير يبدأ بـ `VITE_`؛ هذه تظهر للمستخدم في المتصفح.

## 4. متغيرات تشغيل NestJS API (Runtime secrets)

ضعها **في تطبيق API فقط** ضمن Environment Variables في Coolify، مع حفظ الأسرار كـ secrets، وعدم تسجيلها في Git أو نسخها داخل صور Docker:

```dotenv
NODE_ENV=production
PORT=3000
API_BASE_PATH=api/v1
MONGODB_URI=mongodb+srv://USER:PASSWORD@YOUR-MONGO-HOST/portfolio?retryWrites=true&w=majority
WEB_ORIGIN=https://www.example.com
ADMIN_ORIGIN=https://admin.example.com
SESSION_SECRET=REPLACE_WITH_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
SESSION_COOKIE_NAME=loay_portfolio_session
MEDIA_STORAGE_PROVIDER=r2
R2_ACCOUNT_ID=YOUR_ACCOUNT_ID
R2_ACCESS_KEY_ID=YOUR_R2_ACCESS_KEY
R2_SECRET_ACCESS_KEY=YOUR_R2_SECRET_KEY
R2_BUCKET_NAME=YOUR_BUCKET
R2_PUBLIC_BASE_URL=https://media.example.com
MAX_IMAGE_BYTES=5242880
MAX_PDF_BYTES=10485760
CONTACT_RATE_LIMIT_ENABLED=true
```

**لا تنشر القيم النموذجية أعلاه كما هي.** استخدم اسم قاعدة بيانات ومُضيفًا وصلاحيات حقيقية. كلمة مرور Mongo داخل URI يجب أن تكون URL-encoded عند وجود رموز خاصة. يمكن إنشاء سر جلسات قوي بالأمر `openssl rand -hex 32` على جهاز آمن؛ لا تضع النتيجة في المستودع.

- `ADMIN_ORIGIN` و`WEB_ORIGIN` يجب أن يكونا عنواني HTTPS دقيقين، **دون `/` أخيرة أو مسار إضافي**. يستخدمهما API لضبط CORS والتحقق من Origin.
- يجب أن تكون لوحة التحكم والـ API على نطاقات فرعية **same-site** تحت الجذر نفسه لتعمل جلسات Cookie الحالية (`SameSite=Lax`). وجودهما على نطاقين جذريين مختلفين يتطلب تعديل سياسة المصادقة وليس مجرد إعدادات Docker.
- `R2_PUBLIC_BASE_URL` هو رابط قراءة الملفات، أما `R2_ACCOUNT_ID` والمفاتيح فهي لاتصال API بحاوية التخزين عبر S3-compatible API. لا حاجة إلى حاوية R2 أو Volume.
- ضع `MEDIA_STORAGE_PROVIDER=r2` صراحة في الإنتاج. **الملفات المحلية القديمة لن تُنسخ آليًا إلى R2**؛ انقل أي مرفقات محلية مستخدمة قبل إلغاء التخزين المحلي، وإلا لن تظهر تلك الوسائط.
- لا تستخدم `localhost` في `MONGODB_URI`: MongoDB خدمة **خارجية**؛ استخدم عنوانها الشبكي الفعلي. راقب TLS، قيود IP، النسخ الاحتياطي، وإتاحة خدمة Mongo.

## 5. Healthchecks داخل الصور / Coolify

| الخدمة | Dockerfile HEALTHCHECK | نوع الاستجابة |
|---|---|---|
| Web | `curl -fsS http://127.0.0.1:80/health` | HTTP 200 / `ok` من Nginx |
| Admin | `curl -fsS http://127.0.0.1:80/health` | HTTP 200 / `ok` من Nginx |
| API | `curl -fsS http://127.0.0.1:${PORT:-3000}/${API_BASE_PATH:-api/v1}/health` | HTTP 200 إن كان MongoDB متصلًا، و503 عند عدم جاهزيته |

**في Coolify:** الـ Healthcheck المفعَّل في لوحة Coolify **يستبدل** Dockerfile `HEALTHCHECK`. إن أردت الاعتماد على الموجود بالصورة فاترك Healthcheck في لوحة Coolify **غير مفعّل**؛ أو اختر HTTP فيه وضع `/health` مع منفذ `80` للموقع والإدارة، و`/api/v1/health` مع منفذ `3000` للـ API، بحيث تحصل على سلوك مكافئ. لا تضع رابط HTTPS العام داخل فحص الحاوية؛ استخدم `127.0.0.1` والمنفذ الداخلي.

إن فشل فحص API بعد التشغيل، اختبر الوصول إلى MongoDB أولًا: مسار health يعتمد على اتصال Mongo، وهذا سلوك مقصود، وليس دليلًا على خطأ `curl`.

## 6. تهيئة المحتوى وحساب المالك لأول مرة

بعد تشغيل API بنجاح واتصاله بقاعدة MongoDB الخارجية، افتح Terminal **لحاوية API** في Coolify (أو `docker exec` إن كنت تدير الحاوية مباشرة):

```sh
# مرة واحدة أوليًا. آمن عند إعادة التشغيل ولا يستبدل المحتوى الموجود.
node dist/cli.js seed

# إنشاء المالك مرة واحدة فقط، بعد ضبط OWNER_EMAIL وOWNER_PASSWORD
# مؤقتًا عبر أسرار API في Coolify (لا تضع كلمة المرور في Git أو أوامر shell).
node dist/cli.js owner
```

- `OWNER_EMAIL` بريد حساب لوحة التحكم الذي توافق عليه، و`OWNER_PASSWORD` كلمة مرور قوية مطابقة للتحقق الموجود في الكود (14+ حرفًا وتتضمن أحرفًا كبيرة وصغيرة ورقمًا ورمزًا).
- بعد إنشاء الحساب، احذف متغير `OWNER_PASSWORD` المؤقت من بيئة التطبيق واحفظ السر في مدير كلمات مرور؛ لا يُنشئ النظام حسابًا افتراضيًا.
- **لا تشغّل seed أو owner عند كل بدء حاوية**؛ كلاهما أمر إداري منفصل عن `CMD` الإنتاج.
- يستورد seed بيانات JSON الأساسية من `/app/src/data` المخزنة في الصورة.

## 7. تجربة بناء مستقل دون Compose (اختياري)

من جذر المستودع، على جهاز يتوفر فيه Docker وإنترنت لتنزيل الحزم:

```sh
# الموقع العام

docker build -f Dockerfile -t loay-portfolio-web \
  --build-arg VITE_PUBLIC_API_BASE_URL=https://api.example.com/api/v1 \
  --build-arg VITE_MEDIA_ORIGIN=https://media.example.com .

# لوحة التحكم

docker build -f apps/admin/Dockerfile -t loay-portfolio-admin \
  --build-arg VITE_ADMIN_API_BASE_URL=https://api.example.com/api/v1 \
  --build-arg VITE_PUBLIC_SITE_URL=https://www.example.com .

# NestJS API (لا تحتوي الصورة على MongoDB أو R2)

docker build -f apps/api/Dockerfile -t loay-portfolio-api .
```

**اختبارات داخل كل حاوية بعد التشغيل:**

```sh
curl --fail http://127.0.0.1:80/health          # web / admin
curl --fail http://127.0.0.1:3000/api/v1/health # API
```

**اختبارات من المتصفح بعد ربط النطاقات:**

```sh
curl -fsS https://www.example.com/health
curl -fsS https://admin.example.com/health
curl -fsS https://api.example.com/api/v1/health
```

ثم افتح الواجهتين في المتصفح، تحقق من ورود محتوى MongoDB، تسجيل دخول المالك، رفع صورة حقيقية من لوحة التحكم وظهورها من R2، وإرسال نموذج تواصل وحفظه في قاعدة البيانات. لا تكتفِ بنتيجة `/health` لاختبار كامل التكامل.

## 8. ترتيب النشر ومراقبة الإخفاقات

1. جهّز MongoDB خارجيًا بصلاحيات محدودة وTLS ونسخ احتياطية، ثم R2 bucket وصلاحياته ورابط HTTPS العام.
2. أنشئ API في Coolify واضبط متغيرات التشغيل. اجعلها متاحة عبر HTTPS واربط قاعدة البيانات.
3. نفّذ `seed` ثم `owner` مرة واحدة، وتحقق من API health.
4. أنشئ Web وAdmin منفصلين، واضبط Build arguments بالنطاقات النهائية، ثم انشرهما.
5. اختبر CORS والجلسات والملفات والرسائل والهواتف؛ فعّل HTTPS والتوجيه الصحيح وقواعد الحماية لدى proxy.
6. احتفظ بنسخة سابقة من الصور وإجراء Rollback، واستعد نسخ Mongo وR2 احتياطيًا من خارج التطبيق.

### ملاحظات مهمة

- **القيود الحالية ليست Docker فقط:** صفحة الموقع تعتمد على API كي تعرض محتواها، وبالتالي تحتاج تشغيل API وقاعدة بيانات سليمة؛ Nginx health وحده لا يقيس جاهزية المحتوى.
- API يستخدم حاليًا محدد معدل طلبات **داخل الذاكرة** وتزامن عمليات إداري داخل عملية واحدة؛ ابدأ بنسخة API واحدة قبل التفكير في التوسع الأفقي.
- لوحة الإدارة لها حماية Login داخل التطبيق ويجب تقييد الوصول إليها وحمايتها عند الحاجة من Coolify/Cloudflare؛ `noindex` ليس إجراء أمن.
- احمِ MongoDB وR2 بمفاتيح خاصة وقلل نطاق صلاحياتها. لا تجعل قاعدة البيانات عامة لكل الإنترنت.
- جرى **فحص ملفات النشر وتهيئتها** في هذه الحزمة، لكن لم يُنفذ بناء Docker محليًا في بيئة إعداد الملفات لعدم توفر Docker ووصول npm registry. **يجب تشغيل أوامر build واختبارات smoke أعلاه قبل اعتماد النشر إنتاجيًا.**

مرجع إعداد Dockerfile في Coolify: https://coolify.io/docs/applications/builds/dockerfile  
مرجع ترتيب Healthchecks: https://coolify.io/docs/applications/configuration/health-checks
