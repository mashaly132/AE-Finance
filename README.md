# AE Finance | نسخة مستقلة

برنامج إدارة حسابات ومشروعات المكاتب الهندسية باستخدام React وVite وSupabase. يتضمن العملاء والمصروفات والإيداعات ونسب الإشراف والتقارير وبوابة العملاء ودعم PWA والمزامنة.

هذه النسخة خاصة بالتثبيت المستقل: لا تتضمن سجلات العملاء أو المعاملات أو بيانات الدخول الخاصة بأي مكتب. استخدم مشروع Supabase جديدًا وموقع Vercel جديدًا.

## 1. تأسيس قاعدة البيانات

أنشئ مشروعًا جديدًا على Supabase. في SQL Editor نفّذ الملفات التالية بالترتيب، مرة واحدة على قاعدة جديدة فقط:

1. `supabase/00_initialize.sql`
2. `supabase/01_features.sql`
3. `supabase/office_accounts.sql`
4. `supabase/engineer_pins.sql`

ملفات التحديثات المؤرخة موجودة للمراجعة؛ لا تحتاج تشغيلها مرة ثانية بعد `01_features.sql`.

من Authentication → Users أنشئ مستخدمًا ببريد المكتب وكلمة مرور قوية، مع تأكيد البريد. عطّل التسجيل العام للمستخدمين. افتح `supabase/02_provision_admin.sql.example`، واستبدل البريد واسم المستخدم واسم المهندس ببياناتك، ثم شغّل محتواه في SQL Editor. استخدم اسم مستخدم إنجليزيًا يبدأ بحرف ويتكون من 3–32 حرفًا أو رقمًا أو شرطة سفلية.

## 2. تشغيل البرنامج محليًا

يتطلب Node.js 22 وnpm. من المجلد الرئيسي:

```bash
npm install
cp .env.example .env
npm run dev
```

على Windows يمكن نسخ `.env.example` يدويًا إلى `.env`.

أضف إعدادات مشروع Supabase الجديد في ملف `.env`:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
VITE_OFFICE_USERNAME=office_admin
VITE_OFFICE_EMAIL=office@example.com
```

يجب أن يتطابق اسم المستخدم والبريد مع بيانات المدير التي أعددتها. البريد هنا إعداد علني للواجهة وليس سرًا. لا تضف كلمات المرور أو مفاتيح service_role/secret إلى متغيرات VITE أو GitHub.

## 3. النشر

ارفع محتويات النسخة إلى مستودع GitHub جديد خاص بك. اربطه بمشروع Vercel جديد، وحدد Vite، والمجلد الرئيسي `.`، وأمر البناء `npm run build`، ومجلد المخرجات `dist`. أضف متغيرات البيئة الأربعة في إعدادات Vercel.

## 4. وظائف Supabase

باستخدام Supabase CLI بعد تسجيل الدخول، ومن مجلد المشروع:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set APP_ORIGINS=https://YOUR_APP.vercel.app,http://localhost:5173
supabase functions deploy office-admin --no-verify-jwt
supabase functions deploy client-portal-admin --no-verify-jwt
supabase functions deploy client-portal --no-verify-jwt
```

تتحقق وظيفتا الإدارة من جلسة المستخدم وصلاحيته داخل الوظيفة. بوابة العملاء العامة تتحقق من كود وصول عشوائي وتطبق تحديد معدل المحاولات. استخدم نطاقك الحقيقي في APP_ORIGINS، وأزل عنوان التطوير عند عدم الحاجة إليه. لا تنشر بيانات حقيقية قبل اختبار تسجيل الدخول وعزل صلاحيات الزوار والمزامنة وبوابة العميل.

## 5. الاستخدام

سجّل الدخول باسم المستخدم وكلمة المرور اللذين اخترتهما. اختر المهندس وأنشئ PIN خاصًا به عند الدخول الأول. من الإعدادات يمكنك إضافة المهندسين وحسابات المكتب وتعديل اللوجو والبنود. النسخة تستخدم الهوية البصرية الأصلية لـ AE Finance كقالب ويمكن تغييرها.

## الاختبارات

```bash
npm run build
npm run test:progress
npm run test:portal
npm run test:office-reports
npm run test:pwa
npm run test:sync
npm run test:navigation
```

نسخة التوزيع معدّة من المصدر الحالي؛ يلزم التحقق من البناء وتطبيق SQL على مشروع تجريبي جديد قبل الاستخدام الفعلي.
