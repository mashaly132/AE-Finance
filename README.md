# AE Finance

نظام لإدارة الحسابات والمصروفات والمشروعات بالمكاتب الهندسية.

## المزايا

- إدارة العملاء والمشروعات والأرصدة المالية.
- تسجيل الإيداعات والمصروفات ونسب الإشراف.
- متابعة الخزينة وطرق التحصيل.
- إدارة المهندسين وبنود المصروفات.
- تقارير مالية وتصدير PDF وExcel في إصدار الويب.
- متابعة تقدم المشروعات وبوابة خاصة بالعملاء في إصدار الويب.

## إصدارات المشروع

| الإصدار | التقنية | الفرع |
| --- | --- | --- |
| Web / PWA | React, Vite, Supabase | [react-vite-migration](https://github.com/mashaly132/AE-Finance/tree/react-vite-migration) |
| Mobile | Flutter, SQLite, Supabase | [master](https://github.com/mashaly132/AE-Finance/tree/master) |

إصدار الويب هو الإصدار المستخدم حاليًا. تفاصيل التشغيل وإعداد البيئة متاحة في [دليل الويب](https://github.com/mashaly132/AE-Finance/blob/react-vite-migration/web/README.md).

## تشغيل إصدار Flutter

يتطلب Flutter SDK ومشروع Supabase مخصصًا للتطبيق. راجع ملفات قاعدة البيانات وسياسات الوصول في مجلد `supabase/` قبل التشغيل.

```bash
bash tools/setup_platforms.sh
flutter pub get
flutter build apk --release --dart-define=SUPABASE_URL=YOUR_PROJECT_URL --dart-define=SUPABASE_ANON_KEY=YOUR_PUBLIC_KEY
```

ملف Android الناتج: `build/app/outputs/flutter-apk/app-release.apk`.

يتضمن المشروع إعدادات GitHub Actions لبناء Android وملف `codemagic.yaml` لإعداد بناء iOS. يتطلب توزيع تطبيق iOS حساب Apple Developer وإعدادات التوقيع الخاصة بالتطبيق.

## بنية المشروع

- `lib/` — تطبيق Flutter.
- `assets/` — ملفات الهوية البصرية.
- `supabase/` — مخطط قاعدة البيانات وملفات SQL.
- `tools/` — أدوات إعداد منصات Flutter.
- `web/` — تطبيق React وملفات إعداد إصدار الويب.

لا تُحفظ مفاتيح الخدمة أو بيانات تسجيل الدخول في المستودع.
