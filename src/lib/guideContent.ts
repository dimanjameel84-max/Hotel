import adminDesktopImg from '../assets/guide/admin-desktop.jpg';
import bookingsDesktopImg from '../assets/guide/bookings-desktop.jpg';
import groupsDesktopImg from '../assets/guide/groups-desktop.jpg';
import guestsDesktopImg from '../assets/guide/guests-desktop.jpg';
import invoiceDesktopImg from '../assets/guide/invoice-desktop.jpg';
import offlineDesktopImg from '../assets/guide/offline-desktop.jpg';
import overviewDesktopImg from '../assets/guide/overview-desktop.jpg';
import overviewMobileImg from '../assets/guide/overview-mobile.jpg';
import reportsDesktopImg from '../assets/guide/reports-desktop.jpg';
import roomsFloorDesktopImg from '../assets/guide/rooms-floor-desktop.jpg';
import roomsMobileImg from '../assets/guide/rooms-mobile.jpg';
import servicesMobileImg from '../assets/guide/services-mobile.jpg';
import servicesStaffDesktopImg from '../assets/guide/services-staff-desktop.jpg';
import settingsDesktopImg from '../assets/guide/settings-desktop.jpg';
import setupDesktopImg from '../assets/guide/setup-desktop.jpg';
import type { AppLanguage } from './i18n';

export type GuideLang = 'ar' | 'ckb' | 'kmr' | 'en';

export type GuideSectionId =
  | 'setup'
  | 'rooms'
  | 'guests'
  | 'bookings'
  | 'groups'
  | 'services'
  | 'reports'
  | 'admin'
  | 'offline';

export type GuideShotId =
  | 'setup-desktop'
  | 'overview-desktop'
  | 'overview-mobile'
  | 'rooms-floor-desktop'
  | 'rooms-mobile'
  | 'guests-desktop'
  | 'bookings-desktop'
  | 'groups-desktop'
  | 'services-staff-desktop'
  | 'services-mobile'
  | 'reports-desktop'
  | 'invoice-desktop'
  | 'admin-desktop'
  | 'settings-desktop'
  | 'offline-desktop';

export interface GuideShotAsset {
  id: GuideShotId;
  src: string;
  device: 'desktop' | 'mobile';
  labels: Record<GuideLang, string>;
}

export const GUIDE_SHOT_ASSETS: Record<GuideShotId, GuideShotAsset> = {
  'setup-desktop': {
    id: 'setup-desktop',
    src: setupDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'نموذج إعداد الفندق الأولي',
      ckb: 'فۆرمی ڕێکخستنی سەرەتایی هۆتێل',
      kmr: 'فۆرما ڕێکخستنا دەستپێکێ یا هۆتێلێ',
      en: 'Initial Hotel Setup Form',
    },
  },
  'overview-desktop': {
    id: 'overview-desktop',
    src: overviewDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'عرض الشبكة الرئيسي (كمبيوتر)',
      ckb: 'پیشاندانی تۆڕی سەرەکی (کۆمپیوتەر)',
      kmr: 'نیشاندانا تۆڕا سەرەکی (کۆمپیوتەر)',
      en: 'Main Grid View (Desktop)',
    },
  },
  'overview-mobile': {
    id: 'overview-mobile',
    src: overviewMobileImg,
    device: 'mobile',
    labels: {
      ar: 'عرض الشبكة الرئيسي (هاتف)',
      ckb: 'پیشاندانی تۆڕی سەرەکی (مۆبایل)',
      kmr: 'نیشاندانا تۆڕا سەرەکی (مۆبایل)',
      en: 'Main Grid View (Mobile)',
    },
  },
  'rooms-floor-desktop': {
    id: 'rooms-floor-desktop',
    src: roomsFloorDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'عرض الطوابق (كمبيوتر)',
      ckb: 'پیشاندانی نهۆمەکان (کۆمپیوتەر)',
      kmr: 'نیشاندانا قاتان (کۆمپیوتەر)',
      en: 'Floor View (Desktop)',
    },
  },
  'rooms-mobile': {
    id: 'rooms-mobile',
    src: roomsMobileImg,
    device: 'mobile',
    labels: {
      ar: 'عرض الطوابق (هاتف)',
      ckb: 'پیشاندانی نهۆمەکان (مۆبایل)',
      kmr: 'نیشاندانا قاتان (مۆبایل)',
      en: 'Floor View (Mobile)',
    },
  },
  'guests-desktop': {
    id: 'guests-desktop',
    src: guestsDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'بطاقة النزيل والإقامة',
      ckb: 'کارتی میوان و مانەوە',
      kmr: 'کارتا مێهڤانی و مانێ',
      en: 'Guest Card & Stay Details',
    },
  },
  'bookings-desktop': {
    id: 'bookings-desktop',
    src: bookingsDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'تفاصيل الحجز المسبق',
      ckb: 'وردەکاریی حجزی پێشوەختە',
      kmr: 'هوورکاتییێن حجزێ بەروەخت',
      en: 'Advance Booking Details',
    },
  },
  'groups-desktop': {
    id: 'groups-desktop',
    src: groupsDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'تصفية المجموعات السياحية والشركات',
      ckb: 'فلتەری گرووپ و کۆمپانیاکان',
      kmr: 'فلتەرێ گرووپ و کۆمپانیان',
      en: 'Tour Group & Company Filter',
    },
  },
  'services-staff-desktop': {
    id: 'services-staff-desktop',
    src: servicesStaffDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'طلبات النزلاء لدى الاستقبال',
      ckb: 'داواکارییەکانی میوان لە پێشوازی',
      kmr: 'داخوازییێن مێهڤانان ل پێشوازییێ',
      en: 'Front-Desk Service Requests',
    },
  },
  'services-mobile': {
    id: 'services-mobile',
    src: servicesMobileImg,
    device: 'mobile',
    labels: {
      ar: 'بوابة خدمات النزيل (هاتف)',
      ckb: 'دەروازەی خزمەتگوزاریی میوان (مۆبایل)',
      kmr: 'دەرگەهێ خزمەتگوزارییا مێهڤانی (مۆبایل)',
      en: 'Guest Service Portal (Mobile)',
    },
  },
  'reports-desktop': {
    id: 'reports-desktop',
    src: reportsDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'تقرير الإيرادات والرسوم البيانية',
      ckb: 'ڕاپۆرتی داهات و هێڵکارییەکان',
      kmr: 'ڕاپۆرتا داهاتی و گرافیکان',
      en: 'Revenue Report & Charts',
    },
  },
  'invoice-desktop': {
    id: 'invoice-desktop',
    src: invoiceDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'نموذج الفاتورة الرسمية للطباعة',
      ckb: 'پسوڵەی فەرمی بۆ چاپکردن',
      kmr: 'پسولەیا فەرمی بۆ چاپکرنێ',
      en: 'Printable Official Invoice',
    },
  },
  'admin-desktop': {
    id: 'admin-desktop',
    src: adminDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'لوحة الإدارة والموظفين والغرف',
      ckb: 'پانێڵی بەڕێوەبردن و کارمەندان',
      kmr: 'پانێلا ڕێڤەبەرییێ و کارمەندان',
      en: 'Admin Console & Staff',
    },
  },
  'settings-desktop': {
    id: 'settings-desktop',
    src: settingsDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'الإعدادات والمحاسبة والشعار',
      ckb: 'ڕێکخستن و ژمێریاری و لۆگۆ',
      kmr: 'ڕێکخستن و ژمێریاری و لۆگۆ',
      en: 'Settings, Accounting & Logo',
    },
  },
  'offline-desktop': {
    id: 'offline-desktop',
    src: offlineDesktopImg,
    device: 'desktop',
    labels: {
      ar: 'نافذة حالة المزامنة والعمل دون إنترنت',
      ckb: 'پەنجەرەی دۆخی هاوکاتکردن و ئۆفلاین',
      kmr: 'پەنجەرا ڕەوشا هەڤدەمکرنێ و ئۆفلاین',
      en: 'Offline & Sync Status Window',
    },
  },
};

export interface GuideSectionMeta {
  id: GuideSectionId;
  chapter: string;
  shots: GuideShotId[];
}

export const GUIDE_SECTIONS_META: GuideSectionMeta[] = [
  { id: 'setup', chapter: '01', shots: ['setup-desktop'] },
  {
    id: 'rooms',
    chapter: '02',
    shots: ['overview-desktop', 'rooms-floor-desktop', 'overview-mobile', 'rooms-mobile'],
  },
  { id: 'guests', chapter: '03', shots: ['guests-desktop'] },
  { id: 'bookings', chapter: '04', shots: ['bookings-desktop'] },
  { id: 'groups', chapter: '05', shots: ['groups-desktop'] },
  { id: 'services', chapter: '06', shots: ['services-staff-desktop', 'services-mobile'] },
  { id: 'reports', chapter: '07', shots: ['reports-desktop', 'invoice-desktop'] },
  { id: 'admin', chapter: '08', shots: ['admin-desktop', 'settings-desktop'] },
  { id: 'offline', chapter: '09', shots: ['offline-desktop'] },
];

export interface GuideSectionText {
  title: string;
  shortTitle: string;
  purpose: string;
  howToUse: string;
  steps: string[];
  notes?: string[];
}

export interface GuideLocaleBundle {
  lang: GuideLang;
  dir: 'rtl' | 'ltr';
  headerTitle: string;
  headerSubtitle: string;
  indexTitle: string;
  searchPlaceholder: string;
  noSearchResults: string;
  clearSearch: string;
  purposeLabel: string;
  howToUseLabel: string;
  stepsLabel: string;
  notesLabel: string;
  zoomHint: string;
  closeZoom: string;
  skip: string;
  close: string;
  backToApp: string;
  prev: string;
  next: string;
  startSetup: string;
  sectionsToggle: string;
  ofLabel: string;
  sections: Record<GuideSectionId, GuideSectionText>;
}

export const GUIDE_LOCALES: Record<GuideLang, GuideLocaleBundle> = {
  ar: {
    lang: 'ar',
    dir: 'rtl',
    headerTitle: 'الدليل الإرشادي التفاعلي — RTM',
    headerSubtitle: 'خطوات عملية لاستخدام جميع أقسام النظام',
    indexTitle: 'فهرس الأقسام',
    searchPlaceholder: 'ابحث عن ميزة أو خطوة...',
    noSearchResults: 'لا توجد نتائج مطابقة للبحث.',
    clearSearch: 'مسح البحث',
    purposeLabel: 'ما وظيفة هذه الميزة؟',
    howToUseLabel: 'كيف أستخدمها؟',
    stepsLabel: 'خطوات التنفيذ',
    notesLabel: 'ملاحظات مهمة',
    zoomHint: 'اضغط على الصورة لتكبيرها',
    closeZoom: 'إغلاق التكبير',
    skip: 'تخطي',
    close: 'إغلاق',
    backToApp: 'العودة للتطبيق',
    prev: 'السابق',
    next: 'التالي',
    startSetup: 'البدء بإعداد الفندق',
    sectionsToggle: 'الأقسام',
    ofLabel: 'من',
    sections: {
      setup: {
        title: 'البداية وإعداد الفندق',
        shortTitle: 'إعداد الفندق',
        purpose: 'تجهيز هوية الفندق وحساب المدير للمرة الأولى قبل بدء العمل اليومي على الغرف والحجوزات.',
        howToUse: 'يظهر نموذج الإعداد مباشرة بعد إغلاق أو تخطي هذا الدليل طالما لم يكتمل الإعداد الأولي.',
        steps: [
          'تحقق من ربط حساب Google للمالك (أو اضغط ربط / تغيير الحساب).',
          'أدخل اسم الفندق (حقل مطلوب) وعنوان الفندق.',
          'أدخل أرقام الهاتف الثلاثة، رقم الواتساب الداخلي، والبريد الإلكتروني إن توفرت.',
          'عيّن «رمز المدير» (حقل مطلوب) ثم اضغط زر «حفظ والبدء».',
        ],
        notes: [
          'يمكن تعديل بيانات الفندق والشعار والأرقام لاحقاً في أي وقت من لوحة الإدارة.',
          'يتكرر ظهور هذا الدليل عند فتح التطبيق حتى يكتمل إعداد الفندق لأول مرة.',
        ],
      },
      rooms: {
        title: 'إدارة الغرف',
        shortTitle: 'إدارة الغرف',
        purpose: 'عرض حالة جميع الغرف فورياً وتنظيمها حسب الطوابق أو النوع أو الحالة، مع إضافة الغرف وتعديلها من الإدارة.',
        howToUse: 'استخدم لوحة الغرف الرئيسية للمتابعة والتصفية، وادخل إلى «الإدارة» لإضافة الغرف أو تعديل بياناتها.',
        steps: [
          'من القائمة الجانبية، اختر عرض «جميع الغرف» للشبكة أو «حسب الطوابق» لعرض الطوابق القابلة للطي.',
          'صفِّ الغرف عبر الحالات: متاحة، مشغولة، محجوزة، تحت التنظيف، تحت الصيانة، أو مستحقة المغادرة.',
          'استخدم القوائم العلوية للتصفية حسب نوع الغرفة أو الشركة / الكروب.',
          'لإضافة أو تعديل غرفة: افتح «الإدارة» ثم قسم إدارة الغرف لإضافة غرفة واحدة، أو تعديل/حذف غرفة، أو إضافة غرف طابق دفعة واحدة.',
        ],
        notes: [
          'تتوفر ميزة تعيين الطوابق تلقائياً للغرف غير المصنّفة داخل لوحة الإدارة.',
          'لا يُسمح بتحويل غرفة مشغولة مباشرة إلى «تحت الصيانة» قبل إخلائها.',
        ],
      },
      guests: {
        title: 'إدارة النزلاء',
        shortTitle: 'إدارة النزلاء',
        purpose: 'تسجيل دخول النزلاء، متابعة الليالي والمدفوعات، البحث عنهم، وتعديل بياناتهم أو نقلهم بين الغرف.',
        howToUse: 'اضغط على أي بطاقة غرفة في اللوحة الرئيسية لفتح نافذة تفاصيل الغرفة والتسكين.',
        steps: [
          'لتسجيل نزيل جديد: اضغط على غرفة متاحة، أدخل الاسم والجوال والشركة/الكروب (اختياري) وتواريخ الدخول والمغادرة.',
          'حدد عدد النزلاء وسعر الليلة والخصم والمدفوع وطريقة الدفع ثم احفظ العملية.',
          'للبحث عن نزيل: اكتب اسمه أو رقم هاتفه أو رقم غرفته في شريط البحث العلوي.',
          'لتعديل البيانات: افتح الغرفة المشغولة، عدّل الحقول المطلوبة واضغط «حفظ التعديل».',
          'لنقل النزيل إلى غرفة أخرى: اضغط «نقل نزيل» من القائمة الجانبية واختر الغرفة الحالية والغرفة المتاحة المستهدفة.',
        ],
        notes: [
          'يُحسب عدد الليالي والمبلغ الإجمالي والمتبقي تلقائياً عند تغيير التواريخ أو الخصم أو المدفوع.',
        ],
      },
      bookings: {
        title: 'إدارة الحجوزات',
        shortTitle: 'إدارة الحجوزات',
        purpose: 'تسجيل الحجوزات المسبقة ومتابعة الوصول والمغادرة والعربون، مع إمكانية التعديل والنقل والإلغاء.',
        howToUse: 'تُدار الحجوزات المسبقة من داخل نافذة الغرفة، وتُتابَع عبر فلاتر القائمة الجانبية.',
        steps: [
          'لإنشاء حجز: افتح الغرفة المطلوبة، انتقل إلى قسم «الحجز المسبق»، وأدخل اسم الزبون والجوال والتواريخ والعربون وطريقة الدفع ثم اضغط «تثبيت الحجز» أو «حفظ الحجز».',
          'لمتابعة الحجوزات: اضغط فلتر «محجوزة» في القائمة الجانبية لعرض الغرف التي تحمل حجزاً مسبقاً.',
          'لمتابعة الوصول والمغادرة: استخدم فلتر «مستحقة المغادرة» لرصد الغرف التي حان موعد خروجها اليوم.',
          'لتعديل الحجز أو إلغائه: افتح الغرفة المحجوزة وعدّل بيانات الحجز أو نفّذ الإلغاء.',
          'لنقل الحجز إلى غرفة أخرى: اضغط «نقل حجز» من القائمة الجانبية واختر الغرفة المصدر والوجهة.',
        ],
        notes: [
          'عند وصول الزبون، يمكنك تحويل الحجز المسبق مباشرة إلى إقامة فعلية من نفس بطاقة الغرفة.',
        ],
      },
      groups: {
        title: 'إدارة المجموعات السياحية',
        shortTitle: 'المجموعات السياحية',
        purpose: 'تجميع غرف الشركات والوفود السياحية في مكان واحد، وإصدار تقاريرها وتنفيذ الإخلاء الجماعي وأرشفتها.',
        howToUse: 'اكتب نفس اسم الشركة أو الكروب عند تسكين أو حجز كل غرفة تابعة للمجموعة، ثم استخدم أدوات التصفية والإخلاء.',
        steps: [
          'لتكوين مجموعة: أدخل نفس اسم الشركة / الكروب في حقل «الشركة / الكروب» عند تسجيل أو حجز كل غرفة.',
          'لإضافة أفراد المجموعة وتوزيعهم: كرر نفس الاسم لكل غرفة مطلوبة وحدد عدد النزلاء وتفاصيل كل غرفة.',
          'لعرض غرف المجموعة وإدارتها: اختر اسمها من قائمة «كل الشركات / الكروبات» أعلى لوحة الغرف.',
          'لمتابعة التقرير أو الإخلاء: اصدر «تقرير الكروب» أو اضغط «إخلاء كروب» من القائمة الجانبية لإنهاء إقامة جميع غرف المجموعة معاً.',
          'للرجوع إلى المجموعات السابقة: اضغط «أرشيف الكروبات» في القائمة الجانبية.',
        ],
        notes: [
          'لا توجد شاشة منفصلة لإنشاء المجموعة؛ تُربط الغرف تلقائياً بمجرد توحيد اسم الشركة / الكروب.',
        ],
      },
      services: {
        title: 'الخدمات ورموز الغرف',
        shortTitle: 'الخدمات والرموز',
        purpose: 'توفير تواصل مباشر بين النزيل ومكتب الاستقبال عبر رمز خاص من 4 خانات لطلب الخدمات واستقبال الردود.',
        howToUse: 'أنشئ رمز الغرفة من داخل بطاقة الغرفة المشغولة، واستقبل الطلبات من أيقونة الجرس في الشريط العلوي.',
        steps: [
          'افتح بطاقة الغرفة المشغولة للنزيل ثم توجه إلى صندوق «رمز خدمة الغرفة».',
          'اضغط زر إنشاء الرمز (أو تدوير/تجديد الرمز لتغيير الرمز القديم) ثم انسخه وسلّمه للنزيل.',
          'يدخل النزيل إلى بوابة خدمات النزيل برقم الغرفة والرمز ليطلب: تنظيف، مناشف، مياه، صيانة، طعام، أو مغادرة.',
          'افتح أيقونة الجرس في الشريط العلوي لعرض الطلبات، تحديث حالتها، والرد المباشر على النزيل.',
        ],
        notes: [
          'يمكن إرسال إشعار مباشر من الاستقبال إلى هاتف النزيل من نفس صندوق رمز الغرفة.',
          'يمكن إخفاء بوابة خدمات النزلاء عن الواجهة العامة من لوحة الإدارة عند الحاجة.',
        ],
      },
      reports: {
        title: 'التقارير والطباعة',
        shortTitle: 'التقارير والطباعة',
        purpose: 'استخراج تقارير الإيرادات والرسوم البيانية وطباعة الفواتير الرسمية وخريطة حالة الفندق وتقارير الكروبات.',
        howToUse: 'تُفتح التقارير المالية من لوحة الإدارة، بينما تُطبع الفواتير من داخل الغرفة أو تقارير المجموعة من القائمة.',
        steps: [
          'لاستخراج تقارير الإيرادات: افتح «الإدارة» وحدد الفترة الزمنية لعرض تقرير الغرف وإيرادات الموظفين وطرق الدفع.',
          'يمكنك تبديل لغة التقرير من أعلى نافذة التقرير ومعاينة الرسوم البيانية قبل الطباعة أو المشاركة كصورة PNG.',
          'لطباعة فاتورة إقامة: افتح نافذة الغرفة واضغط زر الطباعة لإصدار فاتورة منسّقة تحمل شعار الفندق.',
          'لطباعة حالة الفندق كاملة: اضغط «حالة الفندق» من القائمة الجانبية ثم اختر الطباعة.',
        ],
        notes: [
          'تتضمن الفاتورة الرسمية تلقائياً رمزي QR: الأول لرابط التواصل/الموقع الإلكتروني والثاني لموقع الفندق على الخريطة.',
          'يتوفر أيضاً تصدير البيانات إلى ملف CSV/Excel من أعلى لوحة الإدارة.',
        ],
      },
      admin: {
        title: 'لوحة الإدارة والإعدادات',
        shortTitle: 'الإدارة والإعدادات',
        purpose: 'إدارة الموظفين والصلاحيات، جدول الغرف، الحسابات والمصاريف، الهوية البصرية، وإعدادات الأمان.',
        howToUse: 'اضغط «الإدارة» من القائمة الجانبية (متاح لحساب المدير)، واستخدم أيقونتي اللغة والمظهر من الشريط العلوي.',
        steps: [
          'إدارة الموظفين والصلاحيات: أضف الموظف وحدد صلاحيته (كاملة، استقبال، تنظيف وصيانة، أو محاسب) والراتب.',
          'إعدادات الفندق والطباعة: عدّل اسم الفندق، أرقام التواصل، الشعار، عبارات الواجهة، صور الغرف، رابط الخريطة والباركود.',
          'الأمان والخيارات: غيّر كلمة مرور المدير، وتحكّم بإظهار أو إخفاء زر تسجيل الدخول أو بوابة خدمات النزلاء.',
          'اللغات والمظهر: بدّل لغة الواجهة في أي وقت من أيقونة الكرة الأرضية (العربية، سۆرانی، بادینی، English) والمظهر من أيقونة الألوان.',
          'المحاسبة: تابع ملخص الإيرادات والمصاريف والرواتب والسلف والضريبة وصافي الربح، وأدر سندات القبض والمصاريف.',
        ],
        notes: [
          'يتحقق النظام من صلاحيات كل موظف تلقائياً؛ مثلاً لا تظهر إعدادات الإدارة إلا للمدير المخوّل.',
        ],
      },
      offline: {
        title: 'العمل دون إنترنت والمزامنة',
        shortTitle: 'دون إنترنت والمزامنة',
        purpose: 'استمرار العمل وحفظ العمليات محلياً عند انقطاع الإنترنت، ثم مزامنتها تلقائياً عند عودة الاتصال.',
        howToUse: 'راقب أيقونة الاتصال/المزامنة في الشريط العلوي واضغط عليها لعرض التفاصيل أو تنفيذ مزامنة يدوية.',
        steps: [
          'عند انقطاع الاتصال، يستمر التطبيق في العمل وتحفظ العمليات المعلّقة محلياً على الجهاز.',
          'يظهر على أيقونة المزامنة عدد العمليات التي تحتاج متابعة (بانتظار المزامنة، تعارض، أو فشل).',
          'اضغط أيقونة المزامنة لفتح نافذة الحالة ومعاينة وقت آخر مزامنة ومعرّف الجهاز وقائمة العمليات المعلّقة.',
          'عند عودة الإنترنت، تبدأ المزامنة التلقائية مع شاشة انتظار قصيرة «جاري المزامنة، يرجى الانتظار».',
          'في حال وجود تعارض أو فشل، استخدم زر «إعادة المحاولة» أو «تجاهل / اعتماد بيانات السيرفر» أو اضغط «مزامنة الآن».',
        ],
        notes: [
          'مؤشرات الحالة الفعلية في الشريط العلوي: متصل، دون إنترنت، بانتظار المزامنة، جاري المزامنة، تمت المزامنة، فشل أو تعارض.',
        ],
      },
    },
  },
  ckb: {
    lang: 'ckb',
    dir: 'rtl',
    headerTitle: 'ڕێبەری کارلێکەر — RTM',
    headerSubtitle: 'هەنگاوە کردارییەکان بۆ بەکارهێنانی هەموو بەشەکانی سیستەم',
    indexTitle: 'پێڕستی بەشەکان',
    searchPlaceholder: 'گەڕان بۆ تایبەتمەندی یان هەنگاو...',
    noSearchResults: 'هیچ ئەنجامێک نەدۆزرایەوە.',
    clearSearch: 'سڕینەوەی گەڕان',
    purposeLabel: 'ئەرکی ئەم تایبەتمەندییە چییە؟',
    howToUseLabel: 'چۆن بەکاری بهێنم؟',
    stepsLabel: 'هەنگاوەکانی جێبەجێکردن',
    notesLabel: 'تێبینییە گرنگەکان',
    zoomHint: 'بۆ گەورەکردن کرتە لە وێنەکە بکە',
    closeZoom: 'داخستنی گەورەکردن',
    skip: 'تێپەڕاندن',
    close: 'داخستن',
    backToApp: 'گەڕانەوە بۆ سیستەم',
    prev: 'پێشتر',
    next: 'دواتر',
    startSetup: 'دەستپێکردنی ڕێکخستنی هۆتێل',
    sectionsToggle: 'بەشەکان',
    ofLabel: 'لە',
    sections: {
      setup: {
        title: 'دەستپێک و ڕێکخستنی هۆتێل',
        shortTitle: 'ڕێکخستنی هۆتێل',
        purpose: 'ئامادەکردنی زانیاریی هۆتێل و هەژماری بەڕێوەبەر بۆ یەکەم جار پێش دەستپێکردنی کار.',
        howToUse: 'فۆرمی ڕێکخستن ڕاستەوخۆ دوای داخستنی یان تێپەڕاندنی ئەم ڕێبەرە دەردەکەوێت تاوەکو ڕێکخستن تەواو دەبێت.',
        steps: [
          'دڵنیا ببەرەوە لە بەستنەوەی هەژماری Google ی خاوەن (یان گۆڕینی هەژمار).',
          'ناوی هۆتێل (داواکراوە) و ناونیشانی هۆتێل بنووسە.',
          'ژمارە تەلەفۆنەکان، واتسئەپ و ئیمەیڵ بنووسە ئەگەر هەبن.',
          'وشەی نهێنی بەڕێوەبەر دابنێ (داواکراوە) و دوگمەی «پاشەکەوتکردن و دەستپێکردن» دابگرە.',
        ],
        notes: [
          'دواتر دەتوانیت هەموو زانیاری و لۆگۆ و ژمارەکان لە پانێڵی بەڕێوەبردنەوە بگۆڕیت.',
          'ئەم ڕێبەرە هەموو جارێک لە کاتی کردنەوەدا دەردەکەوێت تاوەکو ڕێکخستنی سەرەتایی تەواو دەبێت.',
        ],
      },
      rooms: {
        title: 'بەڕێوەبردنی ژوورەکان',
        shortTitle: 'ژوورەکان',
        purpose: 'پیشاندانی دۆخی هەموو ژوورەکان بە خێرایی و ڕێکخستنیان بەپێی نهۆم یان جۆر یان دۆخ.',
        howToUse: 'داشبۆردی سەرەکی بۆ چاودێری و فلتەرکردن بەکاربهێنە و «بەڕێوەبردن» بۆ زیادکردن و دەستکاری.',
        steps: [
          'لە لیستی لاوەکی «هەموو ژوورەکان» یان «بەپێی نهۆمەکان» هەڵبژێرە.',
          'فلتەر بکە بەپێی دۆخ: بەردەست، پڕ، حجزکراو، پاککردنەوە، چاککردنەوە، یان چوونەدەرەوەی ئەمڕۆ.',
          'لیستەکانی سەرەوە بەکاربهێنە بۆ فلتەرکردن بەپێی جۆری ژوور یان کۆمپانیا / گرووپ.',
          'بۆ زیادکردن یان دەستکاریی ژوور، بچۆ «بەڕێوەبردن» و بەشی ژوورەکان بەکاربهێنە.',
        ],
        notes: [
          'لە پانێڵی بەڕێوەبردنەوە دەتوانیت ژوورەکانی نهۆمێک بە یەکجار زیاد بکەیت.',
          'ناتوانیت ژووری پڕ ڕاستەوخۆ بکەیتە چاککردنەوە پێش چۆڵکردنی.',
        ],
      },
      guests: {
        title: 'بەڕێوەبردنی میوانەکان',
        shortTitle: 'میوانەکان',
        purpose: 'تۆمارکردنی هاتنی میوان، چاودێریی شەو و پارەدان، گەڕان، دەستکاری و گواستنەوەی ژوور.',
        howToUse: 'کرتە لە کارتی هەر ژوورێک بکە لە داشبۆردی سەرەکی بۆ کردنەوەی وردەکارییەکانی.',
        steps: [
          'بۆ تۆمارکردنی میوانی نوێ: ژوورێکی بەردەست بکەرەوە و ناو، مۆبایل، کۆمپانیا/گرووپ و ڕێکەوتەکان بنووسە.',
          'ژمارەی میوان، نرخی شەو، داشکاندن، دراو و شێوازی پارەدان دیاری بکە و پاشەکەوت بکە.',
          'بۆ گەڕان: ناو یان ژمارە مۆبایل یان ژمارەی ژوور لە شوێنی گەڕانی سەرەوە بنووسە.',
          'بۆ دەستکاری: ژوورە پڕەکە بکەرەوە، گۆڕانکاری بکە و «پاشەکەوتکردنی دەستکاری» دابگرە.',
          'بۆ گواستنەوەی میوان: لە لیستی لاوەکی «گواستنەوەی میوان» هەڵبژێرە.',
        ],
        notes: [
          'ژمارەی شەوەکان و کۆی گشتی و بڕی ماوە بە شێوەی خۆکار هەژمار دەکرێن.',
        ],
      },
      bookings: {
        title: 'بەڕێوەبردنی حجزەکان',
        shortTitle: 'حجزەکان',
        purpose: 'تۆمارکردنی حجزی پێشوەختە و چاودێریی گەیشتن و چوونەدەرەوە و پارەی پێشوەختە.',
        howToUse: 'حجزەکان لە ناو کارتی ژووردا بەڕێوە دەبرێن و لە لیستی لاوەکییەوە فلتەر دەکرێن.',
        steps: [
          'ژوورەکە بکەرەوە و بچۆ بەشی حجزی پێشوەختە بۆ نووسینی ناو، مۆبایل، ڕێکەوت و پارەی پێشوەختە.',
          'بۆ بینینی هەموو حجزەکان فلتەری «حجزکراو» لە لیستی لاوەکی هەڵبژێرە.',
          'بۆ بینینی چوونەدەرەوەی ئەمڕۆ فلتەری «چوونەدەرەوەی ئەمڕۆ» بەکاربهێنە.',
          'بۆ دەستکاری یان هەڵوەشاندنەوە، ژوورە حجزکراوەکە بکەرەوە.',
          'بۆ گواستنەوەی حجز، «گواستنەوەی حجز» لە لیستی لاوەکی بەکاربهێنە.',
        ],
        notes: [
          'لە کاتی گەیشتنی میوان، دەتوانیت حجزەکە ڕاستەوخۆ بکەیتە مانەوەی ڕاستەقینە.',
        ],
      },
      groups: {
        title: 'بەڕێوەبردنی گرووپە گەشتیارییەکان',
        shortTitle: 'گرووپەکان',
        purpose: 'کۆکردنەوەی ژوورەکانی کۆمپانیا و گرووپە گەشتیارییەکان، دەرکردنی ڕاپۆرت، بەتاڵکردنی بەکۆمەڵ و ئەرشیف.',
        howToUse: 'هەمان ناوی کۆمپانیا یان گرووپ بۆ هەموو ژوورە پەیوەندیدارەکان بنووسە و دواتر فلتەریان بکە.',
        steps: [
          'بۆ دروستکردنی گرووپ: هەمان ناو لە خانەی «کۆمپانیا / گرووپ» بۆ هەموو ژوورەکانی گرووپەکە بنووسە.',
          'ئەندامانی گرووپ لەسەر ژوورەکان دابەش بکە بە تۆمارکردنی ژمارەی میوان و زانیاریی هەر ژوورێک.',
          'بۆ بینینی ژوورەکانی گرووپ: ناوەکەی لە فلتەری «هەموو کۆمپانیا / گرووپەکان» هەڵبژێرە.',
          'ڕاپۆرتی گرووپ دەربکە یان «چۆڵکردنی گرووپ» لە لیستی لاوەکی بەکاربهێنە بۆ چۆڵکردنی هەموو ژوورەکان بەیەکجار.',
          'بۆ بینینی گرووپە کۆنەکان، «ئەرشیفی گرووپەکان» بکەرەوە.',
        ],
        notes: [
          'شاشەیەکی جیا بۆ دروستکردنی گرووپ نییە؛ ژوورەکان بە خۆکار بە هەمان ناوی گرووپ دەبەسترێنەوە.',
        ],
      },
      services: {
        title: 'خزمەتگوزاری و کۆدی ژوورەکان',
        shortTitle: 'خزمەتگوزارییەکان',
        purpose: 'پەیوەندیی ڕاستەوخۆ لە نێوان میوان و پێشوازی لە ڕێگەی کۆدی ٤ ژمارەیی ژوورەوە.',
        howToUse: 'کۆد لە ناو کارتی ژوورە پڕەکە دروست بکە و داواکارییەکان لە ئایکۆنی زەنگی سەرەوە ببینە.',
        steps: [
          'کارتی ژووری پڕی میوان بکەرەوە و بچۆ بۆ سندوقی «کۆدی خزمەتگوزاریی ژوور».',
          'دوگمەی دروستکردن یان نوێکردنەوەی کۆد دابگرە، کۆپیی بکە و بیدە بە میوان.',
          'میوان بە ژمارەی ژوور و کۆد داوای پاککردنەوە، خاولی، ئاو، چاککردنەوە، خواردن، یان چوونەدەرەوە دەکات.',
          'لە ئایکۆنی زەنگی سەرەوە داواکارییەکان ببینە، دۆخیان نوێ بکەرەوە و وەڵامی میوان بدەرەوە.',
        ],
        notes: [
          'دەتوانیت لە هەمان سندوقەوە ئاگادارکردنەوەی ڕاستەوخۆ بۆ مۆبایلی میوان بنێریت.',
        ],
      },
      reports: {
        title: 'ڕاپۆرت و چاپکردن',
        shortTitle: 'ڕاپۆرت و چاپ',
        purpose: 'دەرکردنی ڕاپۆرتی داهات و هێڵکارییەکان و چاپکردنی پسوڵەی فەرمی و نەخشەی دۆخی هۆتێل.',
        howToUse: 'ڕاپۆرتە داراییەکان لە پانێڵی بەڕێوەبردنەوە دەکرێنەوە و پسوڵە لە ناو کارتی ژوورەوە چاپ دەکرێت.',
        steps: [
          'بۆ ڕاپۆرتی داهات: بچۆ «بەڕێوەبردن» و ماوەی کات دیاری بکە بۆ بینینی داهاتی ژوور و کارمەندان.',
          'زمانەکەی ڕاپۆرت لە سەرەوە بگۆڕە و پێشبینین بکە پێش چاپ یان هاوبەشکردن وەک PNG.',
          'بۆ چاپکردنی پسوڵە: ژوورەکە بکەرەوە و دوگمەی چاپکردن دابگرە.',
          'بۆ چاپکردنی دۆخی گشتیی هۆتێل: «دۆخی هۆتێل» لە لیستی لاوەکی هەڵبژێرە.',
        ],
        notes: [
          'پسوڵەی فەرمی دوو کۆدی QR ی تێدایە بۆ پەیوەندی و شوێنی هۆتێل لەسەر نەخشە.',
          'هەناردەکردنی زانیاری بۆ CSV/Excel لە سەرەوەی پانێڵی بەڕێوەبردن بەردەستە.',
        ],
      },
      admin: {
        title: 'پانێڵی بەڕێوەبردن و ڕێکخستنەکان',
        shortTitle: 'بەڕێوەبردن و ڕێکخستن',
        purpose: 'بەڕێوەبردنی کارمەندان و دەسەڵات، ژوورەکان، ژمێریاری و خەرجی، لۆگۆ و ئاسایشی سیستەم.',
        howToUse: '«بەڕێوەبردن» لە لیستی لاوەکی بکەرەوە (بۆ بەڕێوەبەر) و زمان و ڕووکار لە شریتی سەرەوە بگۆڕە.',
        steps: [
          'کارمەند زیاد بکە و دەسەڵاتی دیاری بکە (تەواو، پێشوازی، پاککردنەوە و چاککردنەوە، یان ژمێریار).',
          'زانیاریی هۆتێل، لۆگۆ، وێنەی ژوورەکان، دەستەواژەکان، لینکی نەخشە و بارکۆد ڕێک بخە.',
          'وشەی نهێنی بەڕێوەبەر و هەڵبژاردەکانی شاردنەوەی دوگمەی چوونەژوورەوە و خزمەتگوزاری کۆنتڕۆڵ بکە.',
          'لە ئایکۆنی جیهان زمان بگۆڕە (العربية، سۆرانی، بادینی، English) و لە ئایکۆنی ڕەنگ ڕووکار بگۆڕە.',
          'پوختەی داهات، خەرجی، مووچە، سلفە، باج و قازانجی پوخت لە هەمان پانێڵ ببینە.',
        ],
        notes: [
          'سیستەم بە شێوەی خۆکار دەسەڵاتی هەر کارمەندێک دەپشکنێت.',
        ],
      },
      offline: {
        title: 'کارکردن بەبێ ئینتەرنێت و هاوکاتکردن',
        shortTitle: 'ئۆفلاین و هاوکاتکردن',
        purpose: 'بەردەوامبوونی کار لە کاتی پچڕانی ئینتەرنێت و پاشەکەوتکردنی کردارەکان تاوەکو هاوکاتکردنی خۆکار.',
        howToUse: 'ئایکۆنی هاوکاتکردن لە شریتی سەرەوە ببینە و کرتەی لێ بکە بۆ وردەکاری یان هاوکاتکردنی دەستی.',
        steps: [
          'لە کاتی نەبوونی ئینتەرنێت، کردارەکان بە سەلامەتی لەسەر ئامێرەکە پاشەکەوت دەکرێن.',
          'ئایکۆنەکە ژمارەی ئەو کردارانە پیشان دەدات کە چاوەڕێی هاوکاتکردنن یان کێشەیان هەیە.',
          'کرتە لە ئایکۆنەکە بکە بۆ بینینی کاتی کۆتا هاوکاتکردن، ناسنامەی ئامێر و لیستی کردارەکان.',
          'کاتێک ئینتەرنێت دەگەڕێتەوە، هاوکاتکردنی خۆکار دەست پێ دەکات لەگەڵ پەیامی چاوەڕوانیی کورت.',
          'ئەگەر ناکۆکی یان هەڵە هەبوو، دوگمەی دووبارە هەوڵدانەوە یان وەرگرتنی داتای سێرڤەر یان «ئێستا هاوکات بکە» بەکاربهێنە.',
        ],
        notes: [
          'نیشانە ڕاستەقینەکان: سەرهێڵ، ئۆفلاین، چاوەڕێ، لە هاوکاتکردندایە، هاوکات کرا، هەڵە/ناکۆکی.',
        ],
      },
    },
  },
  kmr: {
    lang: 'kmr',
    dir: 'rtl',
    headerTitle: 'ڕێبەرێ کارلێکەر — RTM',
    headerSubtitle: 'پێنگاڤێن کرداری بۆ بکارئینانا هەمی پشکێن سیستەمی',
    indexTitle: 'لیستا پشکان',
    searchPlaceholder: 'لێگەڕیان بۆ تایبەتمەندی یان پێنگاڤ...',
    noSearchResults: 'چ ئەنجام نەهاتنە دیتن.',
    clearSearch: 'پاقژکرنا لێگەڕیانێ',
    purposeLabel: 'ئەرکێ ڤێ تایبەتمەندییێ چییە؟',
    howToUseLabel: 'چەوا بکار بینم؟',
    stepsLabel: 'پێنگاڤێن جێبەجێکرنێ',
    notesLabel: 'تێبینییێن گرنگ',
    zoomHint: 'بۆ مەزنکرنێ کلیک ل وێنەی بکە',
    closeZoom: 'گرتنا مەزنکرنێ',
    skip: 'دەربازبوون',
    close: 'گرتن',
    backToApp: 'زڤڕین بۆ سیستەمی',
    prev: 'بەری',
    next: 'پشتی',
    startSetup: 'دەستپێکرنا ڕێکخستنا هۆتێلێ',
    sectionsToggle: 'پشک',
    ofLabel: 'ژ',
    sections: {
      setup: {
        title: 'دەستپێک و ڕێکخستنا هۆتێلێ',
        shortTitle: 'ڕێکخستنا هۆتێلێ',
        purpose: 'ئامادەکرنا پێزانینێن هۆتێلێ و هژمارا ڕێڤەبەری بۆ جارا ئێکێ بەری دەستپێکرنا کاری.',
        howToUse: 'فۆرما ڕێکخستنێ ڕاستەوخۆ پشتی گرتن یان دەربازبوونا ڤی ڕێبەری دیار دبیت هەتا ڕێکخستن تەمام دبیت.',
        steps: [
          'پشتڕاست ببە ژ گرێدانا هژمارا Google یا خودانی (یان گوهۆڕینا هژمارێ).',
          'ناڤێ هۆتێلێ (پێدڤییە) و ناڤنیشانێ هۆتێلێ بنڤیسە.',
          'ژمارێن تەلەفۆنێ، واتسئەپ و ئیمەیلی بنڤیسە ئەگەر هەبن.',
          'پەیڤا نهێنی یا ڕێڤەبەری دابنێ (پێدڤییە) و «تۆمارکرن و دەستپێکرن» کلیک بکە.',
        ],
        notes: [
          'پاشی دشێی هەمی پێزانین و لۆگۆ و ژماران ژ پانێلا ڕێڤەبەرییێ بگوهۆڕی.',
          'ئەڤ ڕێبەرە هەمی جاران ل دەمێ ڤەکرنێ دیار دبیت هەتا ڕێکخستنا دەستپێکێ تەمام دبیت.',
        ],
      },
      rooms: {
        title: 'ڕێڤەبەرییا ژووران',
        shortTitle: 'ژوور',
        purpose: 'نیشاندانا ڕەوشا هەمی ژووران ب بلەز و ڕێکخستنا وان ل دووڤ قات، جۆر یان ڕەوشێ.',
        howToUse: 'داشبۆردا سەرەکی بۆ چاڤدێری و فلتەرکرنێ بکار بینە و «ڕێڤەبەری» بۆ زێدەکرن و دەستکارییێ.',
        steps: [
          'ژ لیستا تەنشتێ «هەمی ژوور» یان «ل دووڤ قاتان» هەلبژێرە.',
          'ل دووڤ ڕەوشێ فلتەر بکە: بەردەست، تژی، حجزکری، پاقژکرن، چێکرن، یان دەرکەفتنا ئەڤرۆ.',
          'لیستێن سەری بکار بینە بۆ فلتەرکرنێ ل دووڤ جۆرێ ژوورێ یان کۆمپانی / گرووپی.',
          'بۆ زێدەکرن یان دەستکارییا ژوورێ، بچۆ «ڕێڤەبەری» و پشکا ژووران بکار بینە.',
        ],
        notes: [
          'د پانێلا ڕێڤەبەرییێ دا دشێی ژوورێن قاتەکی ب ئێکجار زێدە بکەی.',
          'ناچێبیت ژوورەکا تژی ڕاستەوخۆ بکەیە چێکرن بەری چۆلکرنێ.',
        ],
      },
      guests: {
        title: 'ڕێڤەبەرییا مێهڤانان',
        shortTitle: 'مێهڤان',
        purpose: 'تۆمارکرنا هاتنا مێهڤانی، چاڤدێرییا شەڤ و پارەدانێ، لێگەڕیان، دەستکاری و ڤەگوهاستنا ژوورێ.',
        howToUse: 'کلیک ل سەر کارتا هەر ژوورەکێ بکە د داشبۆردا سەرەکی دا.',
        steps: [
          'بۆ تۆمارکرنا مێهڤانێ نوی: ژوورەکا بەردەست ڤەکە و ناڤ، مۆبایل، کۆمپانی/گرووپ و ڕێکەفتان بنڤیسە.',
          'هژمارا مێهڤانان، بهایێ شەڤێ، داشکاندن، پارێ دایی و ڕێکا پارەدانێ دیار بکە و تۆمار بکە.',
          'بۆ لێگەڕیانێ: ناڤ، مۆبایل یان ژمارا ژوورێ ل شریتێ لێگەڕیانێ یێ سەری بنڤیسە.',
          'بۆ دەستکارییێ: ژوورە تژییەکێ ڤەکە، بگوهۆڕە و «تۆمارکرنا گوهۆڕینێ» کلیک بکە.',
          'بۆ ڤەگوهاستنا مێهڤانی: ژ لیستا تەنشتێ «ڤەگوهاستنا مێهڤانی» هەلبژێرە.',
        ],
        notes: [
          'هژمارا شەڤان، کۆیا گشتی و بڕێ مای ب شێوەکێ خۆکار دهێنە هژمارتن.',
        ],
      },
      bookings: {
        title: 'ڕێڤەبەرییا حجزان',
        shortTitle: 'حجز',
        purpose: 'تۆمارکرنا حجزێن بەروەخت و چاڤدێرییا هاتن و دەرکەفتنێ و پارێ پێشوەختە.',
        howToUse: 'حجز د ناڤ کارتا ژوورێ دا دهێنە ڕێڤەبرن و ژ لیستا تەنشتێ دهێنە فلتەرکرن.',
        steps: [
          'ژوورێ ڤەکە و بچۆ پشکا حجزێ بەروەخت بۆ نڤیسینا ناڤ، مۆبایل، ڕێکەفت و پارێ بەروەخت.',
          'بۆ دیتنا هەمی حجزان فلتەرێ «حجزکری» ژ لیستا تەنشتێ هەلبژێرە.',
          'بۆ دیتنا دەرکەفتنا ئەڤرۆ فلتەرێ «دەرکەفتنا ئەڤرۆ» بکار بینە.',
          'بۆ دەستکاری یان هەلوەشاندنێ، ژوورە حجزکرییەکێ ڤەکە.',
          'بۆ ڤەگوهاستنا حجزی، «ڤەگوهاستنا حجزی» ژ لیستا تەنشتێ بکار بینە.',
        ],
        notes: [
          'ل دەمێ هاتنا مێهڤانی، دشێی حجزی ڕاستەوخۆ بکەیە مانا ڕاستەقینە.',
        ],
      },
      groups: {
        title: 'ڕێڤەبەرییا گرووپێن گەشتیاری',
        shortTitle: 'گرووپ',
        purpose: 'کۆمکرنا ژوورێن کۆمپانی و گرووپێن گەشتیاری، دەرئێخستنا ڕاپۆرتێ، چۆلکرنا ب کۆم و ئەرشیف.',
        howToUse: 'هەمان ناڤێ کۆمپانی یان گرووپی بۆ هەمی ژوورێن گرێدایی بنڤیسە و پاشی فلتەر بکە.',
        steps: [
          'بۆ چێکرنا گرووپی: هەمان ناڤ د خانا «کۆمپانی / گرووپ» دا بۆ هەمی ژوورێن گرووپی بنڤیسە.',
          'ئەندامان ل سەر ژووران دابەش بکە ب تۆمارکرنا هژمارا مێهڤانان و پێزانینێن هەر ژوورەکێ.',
          'بۆ دیتنا ژوورێن گرووپی: ناڤێ وی ژ فلتەرێ «هەمی کۆمپانی / گرووپ» هەلبژێرە.',
          'ڕاپۆرتا گرووپی دەربێخە یان «چۆلکرنا گرووپی» ژ لیستا تەنشتێ بکار بینە.',
          'بۆ دیتنا گرووپێن بەرێ، «ئەرشیفێ گرووپان» ڤەکە.',
        ],
        notes: [
          'شاشەکا جودا بۆ چێکرنا گرووپی نینە؛ ژوور ب خۆکار ب هەمان ناڤی دهێنە گرێدان.',
        ],
      },
      services: {
        title: 'خزمەتگوزاری و کۆدێن ژووران',
        shortTitle: 'خزمەتگوزاری',
        purpose: 'پەیوەندییا ڕاستەوخۆ د ناڤبەرا مێهڤانی و پێشوازییێ دا ب ڕێکا کۆدێ ٤ ژمارەیی.',
        howToUse: 'کۆدی د ناڤ کارتا ژوورێ دا چێکە و داخوازییان ژ ئایکۆنێ زەنگی یێ سەری ببینە.',
        steps: [
          'کارتا ژوورە تژییەکێ ڤەکە و بچۆ سندۆقا «کۆدێ خزمەتگوزارییا ژوورێ».',
          'دوگما چێکرن یان نویکرنا کۆدی کلیک بکە، کۆپی بکە و بدە مێهڤانی.',
          'مێهڤان ب ژمارا ژوورێ و کۆدی داخوازا پاقژکرنێ، خاولی، ئاڤ، چێکرن، خوارن یان دەرکەفتنێ دکەت.',
          'ژ ئایکۆنێ زەنگی یێ سەری داخوازییان ببینە، ڕەوشێ نوی بکە و بەرسڤێ بدە.',
        ],
        notes: [
          'دشێی ژ هەمان سندۆقێ ئاگەهدارییا ڕاستەوخۆ بۆ مۆبایلا مێهڤانی بهنێری.',
        ],
      },
      reports: {
        title: 'ڕاپۆرت و چاپکرن',
        shortTitle: 'ڕاپۆرت و چاپ',
        purpose: 'دەرئێخستنا ڕاپۆرتێن داهاتی و گرافیکان و چاپکرنا پسولەیێن فەرمی و نەخشێ ڕەوشا هۆتێلێ.',
        howToUse: 'ڕاپۆرتێن دارایی ژ پانێلا ڕێڤەبەرییێ دهێنە ڤەکرن و پسولە ژ ناڤ کارتا ژوورێ دهێتە چاپکرن.',
        steps: [
          'بۆ ڕاپۆرتا داهاتی: بچۆ «ڕێڤەبەری» و دەمەکی هەلبژێرە بۆ دیتنا داهاتێ ژوور و کارمەندان.',
          'زمانێ ڕاپۆرتێ ل سەری بگوهۆڕە و پێشدیتنێ بکە بەری چاپکرنێ یان پارڤەکرنێ وەک PNG.',
          'بۆ چاپکرنا پسولێ: ژوورێ ڤەکە و دوگما چاپکرنێ کلیک بکە.',
          'بۆ چاپکرنا ڕەوشا هۆتێلێ: «ڕەوشا هۆتێلێ» ژ لیستا تەنشتێ هەلبژێرە.',
        ],
        notes: [
          'پسولەیا فەرمی دوو کۆدێن QR تێدانە بۆ پەیوەندی و جهێ هۆتێلێ ل سەر نەخشەی.',
          'هەناردەکرن بۆ CSV/Excel ل سەرێ پانێلا ڕێڤەبەرییێ هەیە.',
        ],
      },
      admin: {
        title: 'پانێلا ڕێڤەبەرییێ و ڕێکخستنان',
        shortTitle: 'ڕێڤەبەری و ڕێکخستن',
        purpose: 'ڕێڤەبەرییا کارمەندان و دەستهەلاتێ، ژووران، ژمێریاری، لۆگۆ و ئاسایشا سیستەمی.',
        howToUse: '«ڕێڤەبەری» ژ لیستا تەنشتێ ڤەکە و زمان و ڕوویێ سیستەمی ژ شریتێ سەری بگوهۆڕە.',
        steps: [
          'کارمەندان زێدە بکە و دەستهەلاتا وان دیار بکە (تەمام، پێشوازی، پاقژکرن و چێکرن، یان ژمێریار).',
          'پێزانینێن هۆتێلێ، لۆگۆ، وێنێن ژووران، گۆتنان، لینکێ نەخشەی و بارکۆدی ڕێک بئێخە.',
          'پەیڤا نهێنی یا ڕێڤەبەری و دیارکرنا دوگما چوونەژوور و خزمەتگوزارییێ کۆنتڕۆل بکە.',
          'ژ ئایکۆنێ جیهانێ زمان بگوهۆڕە (العربية، سۆرانی، بادینی، English) و ژ ئایکۆنێ ڕەنگان ڕوویێ سیستەمی.',
          'پوختەیا داهات، مەزاختی، مووچە، پێشەکی، باج و قازانجی ل هەمان پانێل ببینە.',
        ],
        notes: [
          'سیستەم ب خۆکار دەستهەلاتا هەر کارمەندەکی دپشکنیت.',
        ],
      },
      offline: {
        title: 'کارکرن بێ ئینتەرنێت و هەڤدەمکرن',
        shortTitle: 'ئۆفلاین و هەڤدەمکرن',
        purpose: 'بەردەوامبوونا کاری ل دەمێ قەتبوونا ئینتەرنێتێ و تۆمارکرنا کریاران هەتا هەڤدەمکرنا خۆکار.',
        howToUse: 'ئایکۆنێ هەڤدەمکرنێ ل شریتێ سەری ببینە و کلیک بکە بۆ هوورکاتییان.',
        steps: [
          'ل دەمێ نەبوونا ئینتەرنێتێ، کریار ب سلامەتی ل سەر ئامێری دهێنە تۆمارکرن.',
          'ئایکۆن هژمارا کریارێن ل هیڤییا هەڤدەمکرنێ یان ئاریشەدار نیشان ددەت.',
          'کلیک بکە بۆ دیتنا دەمێ دویماهی هەڤدەمکرنێ، ناسناما ئامێری و لیستا کریاران.',
          'ل دەمێ زڤڕینا ئینتەرنێتێ، هەڤدەمکرنا خۆکار دەست پێ دکەت دگەل شاشەکا چاڤەڕێبوونێ.',
          'ئەگەر ئاریشە هەبیت، «دووبارە هەول بدە» یان «داتایێ سێرڤەری» یان «نوکە هەڤدەم بکە» بکار بینە.',
        ],
        notes: [
          'نیشانێن ڕاستەقینە: سەرهێل، ئۆفلاین، ل هیڤییێ، دهێتە هەڤدەمکرن، هەڤدەم بوو، شاشی/هەڤڕکی.',
        ],
      },
    },
  },
  en: {
    lang: 'en',
    dir: 'ltr',
    headerTitle: 'Interactive User Guide — RTM',
    headerSubtitle: 'Practical step-by-step instructions for every section of the system',
    indexTitle: 'Section Index',
    searchPlaceholder: 'Search features or steps...',
    noSearchResults: 'No matching instructions found.',
    clearSearch: 'Clear search',
    purposeLabel: 'What does this feature do?',
    howToUseLabel: 'How do I use it?',
    stepsLabel: 'Steps to execute',
    notesLabel: 'Important notes',
    zoomHint: 'Click screenshot to enlarge',
    closeZoom: 'Close preview',
    skip: 'Skip',
    close: 'Close',
    backToApp: 'Back to App',
    prev: 'Previous',
    next: 'Next',
    startSetup: 'Start Hotel Setup',
    sectionsToggle: 'Sections',
    ofLabel: 'of',
    sections: {
      setup: {
        title: 'Getting Started & Hotel Setup',
        shortTitle: 'Hotel Setup',
        purpose: 'Configure your hotel identity and administrator password for the first time before starting daily operations.',
        howToUse: 'The setup form opens right after skipping or finishing this guide while initial setup is incomplete.',
        steps: [
          'Verify your linked owner Google account (or click Link / Change Account).',
          'Enter the Hotel Name (required) and Hotel Address.',
          'Fill in the three contact phone numbers, internal WhatsApp number, and email if available.',
          'Set the Administrator Password (required), then click "Save & Start".',
        ],
        notes: [
          'Hotel details, logo, and phone numbers can be updated anytime later from the Admin Console.',
          'This guide reappears automatically on launch until initial hotel setup is completed.',
        ],
      },
      rooms: {
        title: 'Room Management',
        shortTitle: 'Rooms',
        purpose: 'Track every room status in real time across grid or floor layouts, and manage room records from Admin.',
        howToUse: 'Use the main dashboard to browse and filter rooms, and open Admin Console to add or edit rooms.',
        steps: [
          'From the sidebar, switch between "All Rooms" grid view and collapsible "By Floors" view.',
          'Filter rooms by status: Available, Occupied, Reserved, Cleaning, Maintenance, or Due Checkout.',
          'Use the top dropdowns to filter by room type or company / tour group.',
          'To add or edit rooms: open Admin Console → Rooms Management to create, edit, delete, or bulk-add a floor.',
        ],
        notes: [
          'Admin Console includes automatic floor assignment for rooms without a floor label.',
          'An occupied room cannot be switched directly to Maintenance until checked out.',
        ],
      },
      guests: {
        title: 'Guest Management',
        shortTitle: 'Guests',
        purpose: 'Check in guests, track stays and balances, search quickly, edit details, or transfer rooms.',
        howToUse: 'Click any room card on the main dashboard to open its room detail and stay modal.',
        steps: [
          'To check in a guest: open an available room, enter name, phone, optional company/group, and stay dates.',
          'Set guest count, nightly rate, discount, paid amount, and payment method, then save.',
          'To search: type a guest name, phone number, or room number in the top search bar.',
          'To edit guest details: reopen the occupied room card, update fields, and click Save Changes.',
          'To move a guest: click "Transfer Guest" in the sidebar and select the source and target rooms.',
        ],
        notes: [
          'Nights, total amount, and remaining balance are recalculated automatically whenever dates, discount, or payment change.',
        ],
      },
      bookings: {
        title: 'Booking Management',
        shortTitle: 'Bookings',
        purpose: 'Record advance reservations, monitor arrivals and departures, track deposits, edit, cancel, or transfer.',
        howToUse: 'Manage advance bookings inside the room card and track them via the sidebar filters.',
        steps: [
          'Open the desired room card, go to the Advance Booking section, enter guest name, phone, dates, deposit, and payment method, then save.',
          'Use the "Reserved" sidebar filter to view all rooms holding advance bookings.',
          'Use the "Due Today" filter to track rooms scheduled to check out today.',
          'Open a reserved room card to edit reservation details or cancel it.',
          'Click "Transfer Reservation" in the sidebar to move an advance booking to another room.',
        ],
        notes: [
          'When the guest arrives, you can check them in directly from the same room card.',
        ],
      },
      groups: {
        title: 'Tour Group Management',
        shortTitle: 'Tour Groups',
        purpose: 'Group corporate or tour rooms together, generate group reports, run bulk checkout, and browse history.',
        howToUse: 'Assign the exact same company/group name when registering or booking each room, then filter by that name.',
        steps: [
          'Enter the exact same name in the "Company / Group" field for every room belonging to the group.',
          'Distribute group members across rooms by entering each room’s guest count and stay details.',
          'Select the group name from the top "All Companies / Groups" dropdown to display only its rooms.',
          'Print the live Group Report or click "Group Checkout" in the sidebar to check out all group rooms at once.',
          'Review past groups anytime via "Group Archive" in the sidebar.',
        ],
        notes: [
          'There is no separate "Create Group" screen — rooms link automatically when sharing the same Company / Group name.',
        ],
      },
      services: {
        title: 'Guest Services & Room Codes',
        shortTitle: 'Services & Codes',
        purpose: 'Connect guests directly with reception using a private 4-digit room access code for service requests.',
        howToUse: 'Generate the code inside an occupied room card and handle requests from the header bell icon.',
        steps: [
          'Open an occupied room card and locate the Room Service Code box.',
          'Click Create Code (or Rotate to replace it), copy the 4-digit code, and share it with the guest.',
          'Guests enter room number + code in the Guest Service Portal to request cleaning, towels, water, maintenance, dining, or checkout.',
          'Click the header bell icon to review requests, update their status, and send direct replies.',
        ],
        notes: [
          'You can send direct notifications from reception to the guest inside the same Room Service Code box.',
          'The Guest Service Portal can be hidden from the public screen via Admin Console if desired.',
        ],
      },
      reports: {
        title: 'Reports & Printing',
        shortTitle: 'Reports & Print',
        purpose: 'Generate revenue and staff reports with charts, print official invoices, hotel maps, and group summaries.',
        howToUse: 'Open financial reports in Admin Console, print invoices inside room cards, and print maps from the sidebar.',
        steps: [
          'To generate revenue reports: open Admin Console and select a date range to view room and staff revenue.',
          'Switch the report language inside the modal header and preview charts before printing or sharing as PNG.',
          'To print an invoice: open the room card and click the print button for a formatted receipt with hotel branding.',
          'To print the full room map: click "Hotel Status" in the sidebar and trigger print.',
        ],
        notes: [
          'Official invoices automatically include dual QR codes: contact/website link and hotel map location.',
          'Data export to CSV/Excel is available at the top of the Admin Console.',
        ],
      },
      admin: {
        title: 'Admin Console & Settings',
        shortTitle: 'Admin & Settings',
        purpose: 'Manage employees, roles, rooms, accounting, hotel branding, security, and system preferences.',
        howToUse: 'Open "Admin" from the sidebar (admin access only), and change language or theme from the top header.',
        steps: [
          'Add employees and assign permissions: Full Access, Reception, Housekeeping, or Accountant, plus salary.',
          'Configure hotel name, phone numbers, logo, welcome phrases, room photos, map link, and barcode.',
          'Update the admin password and toggle visibility of the login button or guest service portal.',
          'Switch interface language via the header Globe icon (العربية, سۆرانی, بادینی, English) and theme via the Palette icon.',
          'Review accounting totals (revenue, expenses, salaries, advances, tax, net profit) and manage vouchers and expenses.',
        ],
        notes: [
          'Role permissions are enforced automatically; administration tools appear only for authorized admins.',
        ],
      },
      offline: {
        title: 'Offline Mode & Sync',
        shortTitle: 'Offline & Sync',
        purpose: 'Keep working when the internet drops by saving operations locally, then sync automatically once online.',
        howToUse: 'Check the sync status icon in the top header and click it to inspect details or trigger a manual sync.',
        steps: [
          'While offline, operations remain safely queued locally on the device.',
          'The header sync badge displays how many items need attention (pending, conflict, or failed).',
          'Click the sync icon to view last sync time, device ID, and the list of queued operations.',
          'When connectivity returns, automatic sync runs with a brief blocking progress overlay.',
          'For conflicts or failures, click Retry, Keep Server / Discard, or trigger "Sync Now".',
        ],
        notes: [
          'Actual header states: Online, Offline, Pending Sync, Syncing, Synced, Failed / Conflict.',
        ],
      },
    },
  },
};

export function resolveInitialGuideLang(appLang: AppLanguage): GuideLang {
  if (appLang === 'ckb') return 'ckb';
  if (appLang === 'kmr') return 'kmr';
  if (appLang === 'en') return 'en';
  return 'ar';
}
