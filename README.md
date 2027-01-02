# RTM لإدارة الفنادق (RTM Hotel Management)

نظام متكامل لإدارة الفنادق والغرف والحجوزات والفواتير، يعمل مع Firebase Firestore ويدعم التثبيت كتطبيق ويب تقدمي (PWA) و Google Play TWA.

## تشغيل المشروع على حساب جديد (صفر بيانات)

1. انسخ `firebase-applet-config.example.json` إلى `firebase-applet-config.json` (يبدأ بقيمة `"projectId": "remixed-project-id"` منفصلة عن أي مشروع سابق).
2. أنشئ مشروعاً وقاعدة بيانات Firebase جديدة، ثم حدّث القيم داخل `firebase-applet-config.json` وانشر `firestore.rules`.
3. بعد التشغيل الأول سيفتح التطبيق على شاشة **«إعداد الفندق»** بصلاحية تشغيل مبدئية مدتها **15 يوماً** (مقيّدة الآن أيضاً في قواعد الأمان `firestore.rules`).

> **ملاحظة:** ملف `firebase-applet-config.json` الحالي محفوظ كما هو كي لا ينفصل التطبيق عن المشروع القائم `hotel-system-t1983`.

## متغيرات البيئة (`.env`)

راجع ملف `.env.example` لمعرفة كافة المتغيرات المتاحة:
- `PORT`: منفذ الخادم (افتراضياً `3000`).
- `NODE_ENV`: `development` أو `production`.
- `TRUST_PROXY_HOPS`: عدد طبقات البروكسي الموثوقة (افتراضياً `1` في الإنتاج).
- `ALLOWED_HOSTS`: النطاقات المسموحة لخادم التطوير Vite مفصولة بفواصل.
- `TWA_PACKAGE_NAME` و `TWA_SHA256_FINGERPRINTS`: إعدادات Google Play TWA لمسار `/.well-known/assetlinks.json` (في الإنتاج يرجع المسار `503` إذا لم تُضبط البصمة ما لم يُفعّل `ASSETLINKS_ALLOW_PLACEHOLDER=true`).

## التشغيل المحلي والفحص

1. تثبيت الحزم:
   `npm install`
2. تشغيل الخادم:
   `npm run dev`
3. فحص الأنواع وقواعد الأمان:
   `npm run lint:all`
4. بناء الإنتاج وتشغيله:
   `npm run build && npm start`
5. تشغيل اختبارات المنطق:
   `npm test`

## التوثيق الأمني

راجع [security_spec.md](./security_spec.md) لمعرفة جميع ثوابت الأمان المطبّقة وخطة التحسينات المستقبلية التي تتطلب تحديث مجلد `src/`.
