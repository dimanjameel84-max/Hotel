import { ar } from './locales/ar';
import { en } from './locales/en';
import { ckb } from './locales/ckb';
import { kmr } from './locales/kmr';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppLanguage = 'ar' | 'en' | 'ckb' | 'kmr';

export const LANGUAGE_STORAGE_KEY = 'rtm_hotel_lang';

export interface LanguageOption {
  id: AppLanguage;
  nativeName: string;
  dir: 'rtl' | 'ltr';
  dateLocale: string;
  badge: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    id: 'ar',
    nativeName: 'العربية',
    dir: 'rtl',
    dateLocale: 'ar-IQ',
    badge: 'Ar',
  },
  {
    id: 'en',
    nativeName: 'English',
    dir: 'ltr',
    dateLocale: 'en-US',
    badge: 'Eng',
  },
  {
    id: 'ckb',
    nativeName: 'کوردی (سۆرانی)',
    dir: 'rtl',
    dateLocale: 'ckb-IQ',
    badge: 'Kurd(Sorani)',
  },
  {
    id: 'kmr',
    nativeName: 'کوردی (بادینی)',
    dir: 'rtl',
    dateLocale: 'ckb-IQ',
    badge: 'Kurd(Badini)',
  },
];


export type I18nKeys = keyof typeof ar;
export type TranslationDict = Record<I18nKeys, string>;

export const TRANSLATIONS: Record<AppLanguage, TranslationDict> = {
  ar,
  en,
  ckb,
  kmr,
};

let activeLangCache: AppLanguage | null = null;

export function getSavedLanguage(): AppLanguage {
  if (activeLangCache) return activeLangCache;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LANGUAGE_STORAGE_KEY) : null;
    if (raw === 'ar' || raw === 'en' || raw === 'ckb' || raw === 'kmr') {
      activeLangCache = raw;
      return raw;
    }
  } catch {
    // ignore storage restriction
  }
  activeLangCache = 'ar';
  return 'ar';
}

export function getLanguageMeta(lang: AppLanguage): LanguageOption {
  return LANGUAGE_OPTIONS.find((o) => o.id === lang) || LANGUAGE_OPTIONS[0];
}

export function formatTemplate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : ''
  );
}

export function translateRoomStatus(status: string, lang: AppLanguage = getSavedLanguage()): string {
  const t = TRANSLATIONS[lang];
  const s = String(status || '').trim();
  if (s === 'متاحة') return t.statusAvailable;
  if (s === 'مشغولة') return t.statusOccupied;
  if (s === 'تحت التنظيف') return t.statusCleaning;
  if (s === 'تحت الصيانة') return t.statusMaintenance;
  if (s === 'محجوزة') return t.statusReserved;
  return s;
}

export function translateRoomType(type: string, lang: AppLanguage = getSavedLanguage()): string {
  const t = TRANSLATIONS[lang];
  const v = String(type || '').trim();
  if (v === 'مفردة') return t.typeSingle;
  if (v === 'مزدوجة') return t.typeDouble;
  if (v === 'ثلاثية') return t.typeTriple;
  if (v === 'رباعية') return t.typeQuad;
  if (v === 'غرفة وصالة') return t.typeSuite1;
  if (v === 'غرفتين وصالة') return t.typeSuite2;
  if (v === 'VIP') return t.typeVip;
  return v;
}

export function translatePaymentMethod(method: string, lang: AppLanguage = getSavedLanguage()): string {
  const t = TRANSLATIONS[lang];
  const m = String(method || '').trim();
  if (m === 'نقدي') return t.payCash;
  if (m === 'كروب / شركة') return t.payGroupCompany;
  return m;
}

export function getI18nForLang(lang: AppLanguage) {
  const meta = getLanguageMeta(lang);
  const dict = TRANSLATIONS[lang];
  return {
    lang,
    dir: meta.dir,
    isRtl: meta.dir === 'rtl',
    dateLocale: meta.dateLocale,
    t: dict,
    tf: (key: I18nKeys, vars?: Record<string, string | number>) => formatTemplate(dict[key], vars),
    trStatus: (s: string) => translateRoomStatus(s, lang),
    trType: (tp: string) => translateRoomType(tp, lang),
    trPayment: (m: string) => translatePaymentMethod(m, lang),
  };
}

const EXACT_ERROR_MAP: Record<string, { en: string; ckb: string; kmr: string }> = {
  'قاعدة البيانات السحابية غير مربوطة بعد.': {
    en: 'Cloud database is not configured yet.',
    ckb: 'بنکەدراوەی هەوری هێشتا نەبەستراوەتەوە.',
    kmr: 'بنگەهێ داتایان یێ هەوری هێشتا نەهاتیە گرێدان.',
  },
  'هذه العملية متاحة للمدير فقط.': {
    en: 'This action is restricted to Admin only.',
    ckb: 'ئەم کردارە تەنها بۆ ئەدمین بەردەستە.',
    kmr: 'ئەڤ کریارە بتنێ بۆ ئەدمینی یە.',
  },
  'انتهت صلاحية اعتماد الهوية. أعد إدخال الرمز السري.': {
    en: 'Authorization expired. Re-enter password.',
    ckb: 'ماوەی پشتڕاستکردنەوە کۆتایی هات. دووبارە وشەی نهێنی بنووسە.',
    kmr: 'دەمێ پشتڕاستکرنێ ب دوماهی هات. دووبارە پەیڤا نهێنی بنڤیسە.',
  },
  'حجم الصورة كبير جداً. يرجى اختيار صورة أصغر.': {
    en: 'Image size is too large. Choose a smaller image.',
    ckb: 'قەبارەی وێنەکە زۆر گەورەیە. وێنەیەکی بچووکتر هەڵبژێرە.',
    kmr: 'قەبارێ وێنەی گەلەک مەزنە. وێنەکێ بچووکتر هەلبژێرە.',
  },
  'لم يتم اختيار أو إعداد الفندق بعد.': {
    en: 'No hotel selected or initialized yet.',
    ckb: 'هێشتا هیچ هۆتێلێک هەڵنەبژێردراوە.',
    kmr: 'هێشتا چ هۆتێل نەهاتینە هەلبژارتن.',
  },
  'يجب أن يكون حساب Google موثّق البريد الإلكتروني.': {
    en: 'Google account email must be verified.',
    ckb: 'پێویستە ئیمەیڵی هەژماری Google پشتڕاستکرابێتەوە.',
    kmr: 'دڤێت ئیمەیڵا هەژمارا Google یا پشتڕاستکری بیت.',
  },
  'النظام غير مهيّأ بعد.': {
    en: 'System is not initialized yet.',
    ckb: 'سیستەم هێشتا ڕێکنەخراوە.',
    kmr: 'سیستەم هێشتا نەهاتیە ڕێکخستن.',
  },
  'لم يتم العثور على إعدادات الأمان الخاصة بالفندق.': {
    en: 'Hotel security settings not found.',
    ckb: 'ڕێکخستنەکانی پاراستنی هۆتێل نەدۆزرانەوە.',
    kmr: 'ڕێکخستنێن پاراستنێ یێن هۆتێلێ نەهاتنە دیتن.',
  },
  'تعذر الاتصال بخدمة البيانات السحابية حالياً.': {
    en: 'Could not connect to cloud database right now.',
    ckb: 'ئێستا نەتوانرا پەیوەندی بە خزمەتگوزاری هەورەوە بکرێت.',
    kmr: 'نوکە پەیوەندی ب خزمەتگوزارییا عەوری نەهاتە کرن.',
  },
  'أكمل الحقول المطلوبة (اسم الفندق ورمز المدير).': {
    en: 'Enter hotel name and admin password.',
    ckb: 'ناوی هۆتێل و وشەی نهێنی بەڕێوەبەر بنووسە.',
    kmr: 'ناڤێ هۆتێلێ و پەیڤا نهێنی یا ئەدمینی بنڤیسە.',
  },
  'رمز المدير يجب ألا يقل عن 3 رموز.': {
    en: 'Admin password must be at least 3 characters.',
    ckb: 'وشەی نهێنی بەڕێوەبەر نابێت لە ٣ هێما کەمتر بێت.',
    kmr: 'پەیڤا نهێنی یا ئەدمینی نابیت ژ ٣ نیشانان کێمتر بیت.',
  },
  'يوجد فندق مهيّأ مسبقاً لهذا الحساب. لا يمكن إعادة التهيئة من الواجهة.': {
    en: 'A hotel is already set up for this account.',
    ckb: 'پێشتر هۆتێلێک بۆ ئەم هەژمارە دروست کراوە.',
    kmr: 'پێشتر هۆتێلەک بۆ ڤێ هەژمارێ هاتیە دروستکرن.',
  },
  'يرجى تسجيل الدخول بحساب Google المعتمد للمنشأة أولاً.': {
    en: 'Sign in with the authorized Google account first.',
    ckb: 'سەرەتا بە هەژماری Googleی باوەڕپێکراو بچۆ ژوورەوە.',
    kmr: 'بەری هەمی تشتان ب هەژمارا Google یا باوەڕپێکری بچۆ ژوور.',
  },
  'حساب Google الحالي غير مصرح له بإدارة هذا الفندق.': {
    en: 'This Google account is not authorized for this hotel.',
    ckb: 'ئەم هەژماری Googleە مۆڵەتی ئەم هۆتێلەی نییە.',
    kmr: 'ئەڤ هەژمارا Google مۆلەتا ڤێ هۆتێلێ نینە.',
  },
  'الحساب أو الرمز السري غير صحيح.': {
    en: 'Incorrect account or password.',
    ckb: 'هەژمار یان وشەی نهێنی هەڵەیە.',
    kmr: 'هەژمار یان پەیڤا نهێنی خەلەتە.',
  },
  'تحقق من الحساب والرمز السري.': {
    en: 'Verify account and password.',
    ckb: 'هەژمار و وشەی نهێنی بپشکنە.',
    kmr: 'هەژمار و پەیڤا نهێنی بپشکنە.',
  },
  'يرجى إدخال رقم سري جديد لا يقل عن 3 رموز.': {
    en: 'New password must be at least 3 characters.',
    ckb: 'وشەی نهێنی نوێ نابێت لە ٣ هێما کەمتر بێت.',
    kmr: 'پەیڤا نهێنی یا نوو نابیت ژ ٣ نیشانان کێمتر بیت.',
  },
  'الرقم السري الحالي للأدمن غير صحيح.': {
    en: 'Current admin password is incorrect.',
    ckb: 'وشەی نهێنی ئێستای ئەدمین هەڵەیە.',
    kmr: 'پەیڤا نهێنی یا نوکە یا ئەدمینی خەلەتە.',
  },
  'تم تحديث الرقم السري للأدمن بنجاح.': {
    en: 'Admin password updated.',
    ckb: 'وشەی نهێنی ئەدمین نوێکرایەوە.',
    kmr: 'پەیڤا نهێنی یا ئەدمینی نوو بوو.',
  },
  'صيغة البريد الإلكتروني غير صالحة.': {
    en: 'Invalid email format.',
    ckb: 'شێوازی ئیمەیڵ نادروستە.',
    kmr: 'شێوازێ ئیمەیڵێ نەدروستە.',
  },
  'أدخل رابط خرائط جوجل (http/https) أو إحداثيات صحيحة.': {
    en: 'Enter a valid Google Maps link or coordinates.',
    ckb: 'لینکێکی دروستی نەخشەی گووگڵ یان کۆردینەیت بنووسە.',
    kmr: 'لینکەکێ دروست یێ نەخشێ گوگڵ یان کۆردینەیتان بنڤیسە.',
  },
  'إعدادات الفندق غير موجودة.': {
    en: 'Hotel settings not found.',
    ckb: 'ڕێکخستنەکانی هۆتێل نەدۆزرانەوە.',
    kmr: 'ڕێکخستنێن هۆتێلێ نەهاتنە دیتن.',
  },
  'يرجى إدخال اسم الموظف.': {
    en: 'Enter employee name.',
    ckb: 'ناوی کارمەند بنووسە.',
    kmr: 'ناڤێ فەرمانبەری بنڤیسە.',
  },
  'هذا الاسم محجوز للنظام.': {
    en: 'This name is reserved.',
    ckb: 'ئەم ناوە پارێزراوە.',
    kmr: 'ئەڤ ناڤە یێ پاراستیە.',
  },
  'الرمز السري يجب ألا يقل عن 3 رموز.': {
    en: 'Password must be at least 3 characters.',
    ckb: 'وشەی نهێنی نابێت لە ٣ هێما کەمتر بێت.',
    kmr: 'پەیڤا نهێنی نابیت ژ ٣ نیشانان کێمتر بیت.',
  },
  'اسم الموظف مسجل مسبقاً.': {
    en: 'Employee name already exists.',
    ckb: 'ناوی کارمەند پێشتر هەیە.',
    kmr: 'ناڤێ فەرمانبەری پێشتر هەیە.',
  },
  'تعذر العثور على سجل الموظف المطلوب تعديله.': {
    en: 'Employee record not found.',
    ckb: 'تۆماری کارمەند نەدۆزرایەوە.',
    kmr: 'تۆمارا فەرمانبەری نەهاتە دیتن.',
  },
  'تعذر العثور على سجل الموظف المطلوب حذفه.': {
    en: 'Employee record not found.',
    ckb: 'تۆماری کارمەند نەدۆزرایەوە.',
    kmr: 'تۆمارا فەرمانبەری نەهاتە دیتن.',
  },
  'أدخل رقم الغرفة.': {
    en: 'Enter room number.',
    ckb: 'ژمارەی ژوور بنووسە.',
    kmr: 'ژمارا ژوورێ بنڤیسە.',
  },
  'نوع الغرفة غير صالح.': {
    en: 'Invalid room type.',
    ckb: 'جۆری ژوور نادروستە.',
    kmr: 'جۆرێ ژوورێ نەدروستە.',
  },
  'تعذر العثور على الغرفة.': {
    en: 'Room not found.',
    ckb: 'ژوورەکە نەدۆزرایەوە.',
    kmr: 'ژوور نەهاتە دیتن.',
  },
  'لا يمكن وضع غرفة مشغولة تحت الصيانة.': {
    en: 'Cannot maintain an occupied room.',
    ckb: 'ناکرێت ژووری گیراو بخرێتە چاککردنەوە.',
    kmr: 'ژوورەکا گرتی ناکەڤیتە سەخبێریێ.',
  },
  'الغرفة مشغولة حالياً ولا يمكن تحويلها.': {
    en: 'Room is currently occupied.',
    ckb: 'ژوور ئێستا گیراوە.',
    kmr: 'ژوور نوکە گرتیە.',
  },
  'الغرفة محددة تحت الصيانة من قبل الإدارة.': {
    en: 'Room is under maintenance.',
    ckb: 'ژوور لە چاککردنەوەدایە.',
    kmr: 'ژوور د سەخبێریێ دایە.',
  },
  'الغرفة محددة تحت الصيانة من قبل الإدارة ولا يمكن تسكينها.': {
    en: 'Room is under maintenance.',
    ckb: 'ژوور لە چاککردنەوەدایە و ناکرێت تۆمار بکرێت.',
    kmr: 'ژوور د سەخبێریێ دایە و ناهێتە ئاکنجیکرن.',
  },
  'الغرفة تحت التنظيف. يرجى تأكيد إتمام التنظيف وإتاحتها أولاً.': {
    en: 'Room is under cleaning. Mark clean first.',
    ckb: 'ژوور لە پاککردنەوەدایە. سەرەتا پاککردنەوە تەواو بکە.',
    kmr: 'ژوور د پاقژکرنێ دایە. سەرەتا پاقژکرنێ تەمام بکە.',
  },
  'يرجى اختيار غرفة مصدر وغرفة وجهة مختلفتين.': {
    en: 'Select two different rooms.',
    ckb: 'دوو ژووری جیاواز هەڵبژێرە.',
    kmr: 'دوو ژوورێن جودا هەلبژێرە.',
  },
  'تعذر العثور على الغرف المختارة.': {
    en: 'Selected rooms not found.',
    ckb: 'ژوورەکان نەدۆزرانەوە.',
    kmr: 'ژوور نەهاتنە دیتن.',
  },
  'لا يوجد حجز مثبت في الغرفة المصدر.': {
    en: 'No booking in source room.',
    ckb: 'هیچ حجزێک لە ژووری سەرچاوە نییە.',
    kmr: 'چ گرتن د ژوورا سەرچاوێ دا نینن.',
  },
  'الغرفة الوجهة تحتوي على حجز مسبق.': {
    en: 'Target room already has a booking.',
    ckb: 'ژووری مەبەست حجزی پێشوەختەی هەیە.',
    kmr: 'ژوورا مەبەست گرتنا پێشوەخت تێدایە.',
  },
  'يرجى اختيار اسم الشركة أو الكروب.': {
    en: 'Select a company or group.',
    ckb: 'کۆمپانیا یان گرووپ هەڵبژێرە.',
    kmr: 'کومپانی یان گروپ هەلبژێرە.',
  },
  'لا توجد عملية محفوظة للتراجع عنها.': {
    en: 'Nothing to undo.',
    ckb: 'هیچ کردارێک نییە بۆ پاشگەزبوونەوە.',
    kmr: 'چ کریار نینن بۆ پاشڤەزڤڕینێ.',
  },
  'أدخل اسم الشركة أو الكروب.': {
    en: 'Enter company or group name.',
    ckb: 'ناوی کۆمپانیا یان گرووپ بنووسە.',
    kmr: 'ناڤێ کومپانیێ یان گروپی بنڤیسە.',
  },
  'صيغة التاريخ غير صالحة.': {
    en: 'Invalid date format.',
    ckb: 'شێوازی بەروار نادروستە.',
    kmr: 'شێوازێ مێژوویێ نەدروستە.',
  },
  'رمز المطور غير صحيح!': {
    en: 'Incorrect developer password!',
    ckb: 'وشەی نهێنی گەشەپێدەر هەڵەیە!',
    kmr: 'پەیڤا نهێنی یا گەشەپێدەری خەلەتە!',
  },
  'رمز المطور مثبّت من النظام ولا يمكن تغييره من الواجهة.': {
    en: 'Developer password is fixed by the system.',
    ckb: 'وشەی نهێنی گەشەپێدەر لە سیستەمەوە جێگیر کراوە.',
    kmr: 'پەیڤا نهێنی یا گەشەپێدەری ژ سیستەمی هاتیە چەسپاندن.',
  },
  'تم التحقق بنجاح. يمكنك تعديل فترة التشغيل.': {
    en: 'Verified. You can update the license period.',
    ckb: 'پشتڕاست کرایەوە. دەتوانیت ماوەی مۆڵەت بگۆڕیت.',
    kmr: 'هاتە پشتڕاستکرن. دشێی ماوێ مۆلەتێ بگوهۆڕی.',
  },
  'تم التحقق بنجاح. يمكنك تعديل فترة التشغيل وإعدادات Google Play.': {
    en: 'Verified. You can update the license period.',
    ckb: 'پشتڕاست کرایەوە. دەتوانیت ماوەی مۆڵەت بگۆڕیت.',
    kmr: 'هاتە پشتڕاستکرن. دشێی ماوێ مۆلەتێ بگوهۆڕی.',
  },
  'تم تحديث إعدادات الترخيص والتشغيل بنجاح!': {
    en: 'License settings updated!',
    ckb: 'ڕێکخستنەکانی مۆڵەت نوێکرانەوە!',
    kmr: 'ڕێکخستنێن مۆلەتێ نوو بوون!',
  },
  'انتهت صلاحية تفعيل النظام. يرجى مراجعة المطور لتجديد الترخيص.': {
    en: 'System license expired. Please contact system WhatsApp (009647701608277) to renew activation.',
    ckb: 'مۆڵەتی سیستەم بەسەرچووە. تکایە پەیوەندی بە واتساپی سیستەمەوە بکە (009647701608277) بۆ نوێکردنەوە.',
    kmr: 'مۆلەتا سیستەمی ب دوماهی هات. هیڤیە پەیوەندیێ ب واتساپێ سیستەمی بکە (009647701608277) بۆ نووکرنێ.',
  },
  'انتهت صلاحية تفعيل النظام أو تم إيقافه. يرجى مراجعة المطور لتجديد الترخيص.': {
    en: 'System license expired or stopped. Please contact system WhatsApp (009647701608277) to renew.',
    ckb: 'مۆڵەتی سیستەم بەسەرچووە یان ڕاگیراوە. تکایە پەیوەندی بە واتساپی سیستەمەوە بکە (009647701608277).',
    kmr: 'مۆلەتا سیستەمی ب دوماهی هات یان ڕاگرتیە. هیڤیە پەیوەندیێ ب واتساپێ سیستەمی بکە (009647701608277).',
  },
  'انتهت صلاحية تفعيل النظام. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.': {
    en: 'System license expired. Please contact system WhatsApp (009647701608277) to renew activation.',
    ckb: 'مۆڵەتی سیستەم بەسەرچووە. تکایە پەیوەندی بە واتساپی سیستەمەوە بکە (009647701608277) بۆ نوێکردنەوە.',
    kmr: 'مۆلەتا سیستەمی ب دوماهی هات. هیڤیە پەیوەندیێ ب واتساپێ سیستەمی بکە (009647701608277) بۆ نووکرنێ.',
  },
  'انتهت صلاحية تفعيل النظام أو تم إيقافه. يرجى التواصل مع واتساب النظام (009647701608277) لتجديد الترخيص.': {
    en: 'System license expired or stopped. Please contact system WhatsApp (009647701608277) to renew.',
    ckb: 'مۆڵەتی سیستەم بەسەرچووە یان ڕاگیراوە. تکایە پەیوەندی بە واتساپی سیستەمەوە بکە (009647701608277).',
    kmr: 'مۆلەتا سیستەمی ب دوماهی هات یان ڕاگرتیە. هیڤیە پەیوەندیێ ب واتساپێ سیستەمی بکە (009647701608277).',
  },
  'انتهت صلاحية الترخيص.': {
    en: 'License expired.',
    ckb: 'مۆڵەت بەسەرچووە.',
    kmr: 'مۆلەت ب دوماهی هاتیە.',
  },
  'أدخل فئة المصروف.': {
    en: 'Enter expense category.',
    ckb: 'جۆری خەرجی بنووسە.',
    kmr: 'جۆرێ مەزاختی بنڤیسە.',
  },
  'أدخل مبلغ مصروف صحيح أكبر من صفر.': {
    en: 'Enter a valid expense amount above zero.',
    ckb: 'بڕی خەرجی دروست بنووسە.',
    kmr: 'بڕەکێ دروست بنڤیسە.',
  },
  'أدخل مبلغ السلفة أكبر من صفر.': {
    en: 'Enter an advance amount above zero.',
    ckb: 'بڕی سلفە بنووسە.',
    kmr: 'بڕێ سلفێ بنڤیسە.',
  },
  'تاريخ نهاية الإجازة يجب أن يكون مساوياً أو بعد تاريخ البداية.': {
    en: 'Leave end date must be on or after start date.',
    ckb: 'بەرواری کۆتایی مۆڵەت دەبێت دوای دەستپێک بێت.',
    kmr: 'مێژووا دوماهیا مۆلەتێ دڤێت پشتی دەستپێکێ بیت.',
  },
  'يرجى إدخال اسم المستلم أو الجهة.': {
    en: 'Enter recipient or party name.',
    ckb: 'ناوی وەرگر یان لایەن بنووسە.',
    kmr: 'ناڤێ وەرگری یان لایەنی بنڤیسە.',
  },
  'أدخل مبلغاً صحيحاً أكبر من صفر.': {
    en: 'Enter a valid amount greater than zero.',
    ckb: 'بڕێکی دروست زیاتر لە سفر بنووسە.',
    kmr: 'بڕەکێ دروست پتر ژ سفرێ بنڤیسە.',
  },
  'معرّف السند غير صالح.': {
    en: 'Invalid voucher ID.',
    ckb: 'ناسنامەی وەسڵ نادروستە.',
    kmr: 'ناسناما وەسلێ نەدروستە.',
  },
  'يرجى إدخال الرمز السري للموظف لتأكيد المصروف.': {
    en: 'Enter employee PIN to confirm this expense.',
    ckb: 'وشەی نهێنی کارمەند بنووسە بۆ پشتڕاستکردنەوەی خەرجییەکە.',
    kmr: 'پەیڤا نهێنی یا فەرمانبەری بنڤیسە بۆ پشتڕاستکرنا مەزاختی.',
  },
};

export function translateBackendMessage(raw: string, lang: AppLanguage = getSavedLanguage()): string {
  const msg = String(raw || '').trim();
  if (!msg || lang === 'ar') return msg;
  const exact = EXACT_ERROR_MAP[msg];
  if (exact) return exact[lang];

  const roomExists = msg.match(/^رقم الغرفة \((.+)\) موجود مسبقاً!$/);
  if (roomExists) {
    if (lang === 'en') return `Room (${roomExists[1]}) already exists!`;
    if (lang === 'ckb') return `ژووری (${roomExists[1]}) پێشتر هەیە!`;
    return `ژوورا (${roomExists[1]}) پێشتر هەیە!`;
  }

  const roomUsed = msg.match(/^رقم الغرفة \((.+)\) مستخدم لغرفة أخرى!$/);
  if (roomUsed) {
    if (lang === 'en') return `Room (${roomUsed[1]}) is already used!`;
    if (lang === 'ckb') return `ژووری (${roomUsed[1]}) بۆ ژوورێکی تر بەکارهاتووە!`;
    return `ژوورا (${roomUsed[1]}) بۆ ژوورەکا دی هاتیە بکارئینان!`;
  }

  const dstMaint = msg.match(/^الغرفة الوجهة \((.+)\) تحت الصيانة حالياً\.$/);
  if (dstMaint) {
    if (lang === 'en') return `Room (${dstMaint[1]}) is under maintenance.`;
    if (lang === 'ckb') return `ژووری (${dstMaint[1]}) لە چاککردنەوەدایە.`;
    return `ژوورا (${dstMaint[1]}) د سەخبێریێ دایە.`;
  }

  const srcNotOcc = msg.match(/^الغرفة المصدر \((.+)\) ليست مشغولة حالياً\.$/);
  if (srcNotOcc) {
    if (lang === 'en') return `Room (${srcNotOcc[1]}) is not occupied.`;
    if (lang === 'ckb') return `ژووری (${srcNotOcc[1]}) گیراو نییە.`;
    return `ژوورا (${srcNotOcc[1]}) نەگرتیە.`;
  }

  const dstNotAvail = msg.match(/^الغرفة الوجهة \((.+)\) ليست متاحة حالياً \((.+)\)\.$/);
  if (dstNotAvail) {
    const trS = translateRoomStatus(dstNotAvail[2], lang);
    if (lang === 'en') return `Room (${dstNotAvail[1]}) is not available (${trS}).`;
    if (lang === 'ckb') return `ژووری (${dstNotAvail[1]}) بەردەست نییە (${trS}).`;
    return `ژوورا (${dstNotAvail[1]}) بەردەست نینە (${trS}).`;
  }

  const noGroupRooms = msg.match(/^لا توجد غرف مشغولة حالياً تابعة للكروب \((.+)\)\.$/);
  if (noGroupRooms) {
    if (lang === 'en') return `No occupied rooms for group (${noGroupRooms[1]}).`;
    if (lang === 'ckb') return `هیچ ژوورێک بۆ گرووپی (${noGroupRooms[1]}) نییە.`;
    return `چ ژوور بۆ گروپێ (${noGroupRooms[1]}) نینن.`;
  }

  return msg;
}

interface I18nContextValue {
  lang: AppLanguage;
  dir: 'rtl' | 'ltr';
  isRtl: boolean;
  dateLocale: string;
  setLang: (next: AppLanguage) => void;
  t: TranslationDict;
  tf: (key: I18nKeys, vars?: Record<string, string | number>) => string;
  trStatus: (status: string) => string;
  trType: (type: string) => string;
  trPayment: (method: string) => string;
  trError: (msg: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => getSavedLanguage());

  const setLang = useCallback((next: AppLanguage) => {
    activeLangCache = next;
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    setLangState(next);
  }, []);

  const meta = getLanguageMeta(lang);
  const dict = TRANSLATIONS[lang];

  useEffect(() => {
    activeLangCache = lang;
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.documentElement.dir = meta.dir;
      document.title = dict.appDocTitle;
    }
  }, [lang, meta.dir, dict.appDocTitle]);

  const tf = useCallback(
    (key: I18nKeys, vars?: Record<string, string | number>) => formatTemplate(dict[key], vars),
    [dict]
  );

  const trStatus = useCallback((s: string) => translateRoomStatus(s, lang), [lang]);
  const trType = useCallback((tp: string) => translateRoomType(tp, lang), [lang]);
  const trPayment = useCallback((m: string) => translatePaymentMethod(m, lang), [lang]);
  const trError = useCallback((msg: string) => translateBackendMessage(msg, lang), [lang]);

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      dir: meta.dir,
      isRtl: meta.dir === 'rtl',
      dateLocale: meta.dateLocale,
      setLang,
      t: dict,
      tf,
      trStatus,
      trType,
      trPayment,
      trError,
    }),
    [lang, meta.dir, meta.dateLocale, setLang, dict, tf, trStatus, trType, trPayment, trError]
  );

  return React.createElement(I18nContext.Provider, { value }, children);
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    const lang = getSavedLanguage();
    const meta = getLanguageMeta(lang);
    const dict = TRANSLATIONS[lang];
    return {
      lang,
      dir: meta.dir,
      isRtl: meta.dir === 'rtl',
      dateLocale: meta.dateLocale,
      setLang: () => {},
      t: dict,
      tf: (key, vars) => formatTemplate(dict[key], vars),
      trStatus: (s) => translateRoomStatus(s, lang),
      trType: (tp) => translateRoomType(tp, lang),
      trPayment: (m) => translatePaymentMethod(m, lang),
      trError: (msg) => translateBackendMessage(msg, lang),
    };
  }
  return ctx;
}
