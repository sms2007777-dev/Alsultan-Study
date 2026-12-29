# دليل النشر الخارجي

هذا الدليل يربط المشروع بـ **GitHub** وينشر الواجهة على **Cloudflare Workers** مع بقاء الخلفية والقاعدة على **Lovable Cloud**.

## الخطوة 1: ربط المشروع بـ GitHub

1. في محرر Lovable، افتح قائمة **+** (أسفل يسار الشاشة).
2. اختر **GitHub** → **Connect project**.
3. سجّل الدخول باستخدام حساب GitHub الخاص بك.
4. اختر الحساب/المنظمة التي تريد إنشاء المستودع فيها.
5. اضغط **Create Repository**.

بعد ذلك، كل تعديل في Lovable يُدفع تلقائيًا إلى GitHub، وكل تعديل تدفعه إلى GitHub يتزامن مع Lovable.

## الخطوة 2: إنشاء مشروع Cloudflare Workers

1. سجّل الدخول إلى [Cloudflare Dashboard](https://dash.cloudflare.com).
2. اذهب إلى **Workers & Pages**.
3. اضغط **Create application** → **Workers**.
4. اختر **Deploy a Worker** وسمّه `learnflow-rtl`.
5. اضغط **Deploy**.

## الخطوة 3: إضافة أسرار GitHub

في مستودع GitHub، اذهب إلى:

```
Settings → Secrets and variables → Actions → New repository secret
```

أضف الأسرار التالية:

| الاسم                           | القيمة                       | مصدرها                               |
| ------------------------------- | ---------------------------- | ------------------------------------ |
| `VITE_SUPABASE_URL`             | رابط Supabase الخاص بالمشروع | إعدادات Lovable Cloud                |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | مفتاح Supabase العام         | إعدادات Lovable Cloud                |
| `CLOUDFLARE_API_TOKEN`          | API token من Cloudflare      | Cloudflare → My Profile → API Tokens |
| `CLOUDFLARE_ACCOUNT_ID`         | معرف حساب Cloudflare         | صفحة عامة Workers في Cloudflare      |

> **ملاحظة أمان:** لا تضع هذه القيم أبدًا داخل الملفات في المستودع.

### صلاحيات Cloudflare API Token

عند إنشاء التوكن، امنح هذه الصلاحيات:

- **Cloudflare Workers**: `Edit`
- **Account**: `Cloudflare Workers:Edit`
- **Zone**: لا حاجة لها إذا استخدمت Workers فقط.

## الخطوة 4: التحقق من النشر

1. ادفع أي تغيير إلى فرع `main` في GitHub.
2. اذهب إلى تبويب **Actions** في المستودع.
3. يجب أن ترى workflow باسم **Build and Deploy to Cloudflare Workers** يعمل.
4. بعد نجاحه، افتح رابط الـ Worker من Cloudflare Dashboard.

## ربط نطاق خاص (اختياري)

1. في Cloudflare Dashboard، اذهب إلى **Workers & Pages** → اختر المشروع.
2. اضغط **Settings** → **Triggers** → **Custom Domains**.
3. أضف النطاق الذي تملكه.
4. اتبع تعليمات DNS التي تظهر.

## بدائل أخرى

إذا فضّلت منصة أخرى، يمكن استخدام نفس الملفات بعد تعديل بسيط:

- **Vercel**: استورد المستودع مباشرة، واضبط متغيرات البيئة `VITE_SUPABASE_URL` و `VITE_SUPABASE_PUBLISHABLE_KEY`، ثم فعّل `SPA fallback`.
- **Netlify**: استورد المستودع، واضبط المتغيرات نفسها، وأضف `_redirects` بمحتوى `/* /index.html 200`.

## ملاحظات مهمة

- يتم بناء التطبيق بواسطة **Bun** لأنه أسرع ويستهلك موارد أقل.
- الخلفية (Auth + Database + Storage) تبقى على **Lovable Cloud / Supabase**، لذا لا حاجة لنقل قاعدة البيانات.
- إذا أردت نقل الخلفية بالكامل إلى استضافة خارجية، ستحتاج إلى إعداد مشروع Supabase مستقل وتحديث المتغيرات وإعادة ضبط Auth.
