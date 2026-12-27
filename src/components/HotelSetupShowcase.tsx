import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BellRing,
  Bookmark,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudOff,
  DoorOpen,
  FileSpreadsheet,
  KeyRound,
  Layers,
  LayoutGrid,
  Phone,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
  UserMinus,
  Users,
  Wifi,
  Wrench,
} from 'lucide-react';
import { type AppLanguage, useI18n } from '../lib/i18n';

export const SETUP_SHOWCASE_STORAGE_KEY = 'rtm_setup_showcase_seen_v1';

type FeatureKey =
  | 'rooms'
  | 'bookings'
  | 'guests'
  | 'floors'
  | 'services'
  | 'groups'
  | 'transfers'
  | 'reports'
  | 'expenses'
  | 'offline';

interface ShowcaseLocale {
  title: string;
  subtitle: string;
  skip: string;
  prev: string;
  next: string;
  startSetup: string;
  demoHotel: string;
  demoGuest1: string;
  demoGuest2: string;
  demoCompany: string;
  floor1: string;
  floor2: string;
  floor3: string;
  roomLabel: string;
  nightsLabel: string;
  passLabel: string;
  balanceLabel: string;
  reqCleanLabel: string;
  transferGuestBtn: string;
  transferResBtn: string;
  groupCheckoutBtn: string;
  roomsCountSuffix: string;
  invoiceTitle: string;
  itemStay: string;
  itemPenalty: string;
  itemTotal: string;
  printBtn: string;
  excelBtn: string;
  exp1: string;
  exp2: string;
  exp3: string;
  incomeLabel: string;
  expensesLabel: string;
  netLabel: string;
  offlineBadge: string;
  autoSyncLabel: string;
  queuedOp1: string;
  queuedOp2: string;
  queuedOp3: string;
  syncedLabel: string;
  dueTodayLabel: string;
  currency: string;
  features: Array<{
    key: FeatureKey;
    title: string;
    desc: string;
  }>;
}

const SHOWCASE_COPY: Record<AppLanguage, ShowcaseLocale> = {
  ar: {
    title: 'اكتشف إمكانيات نظام RTM',
    subtitle: 'كل ما تحتاجه لإدارة فندقك من مكان واحد',
    skip: 'تخطي',
    prev: 'السابق',
    next: 'التالي',
    startSetup: 'البدء بإعداد الفندق',
    demoHotel: 'فندق النخيل',
    demoGuest1: 'أحمد سامي',
    demoGuest2: 'سارة علي',
    demoCompany: 'شركة دجلة للسياحة',
    floor1: 'الطابق الأول',
    floor2: 'الطابق الثاني',
    floor3: 'الطابق الثالث',
    roomLabel: 'غرفة',
    nightsLabel: 'ليالٍ',
    passLabel: 'رمز النزيل',
    balanceLabel: 'المتبقي',
    reqCleanLabel: 'طلب تنظيف',
    transferGuestBtn: 'نقل نزيل',
    transferResBtn: 'نقل حجز',
    groupCheckoutBtn: 'إخلاء كروب',
    roomsCountSuffix: 'غرف',
    invoiceTitle: 'فاتورة إقامة',
    itemStay: 'إقامة 3 ليالٍ',
    itemPenalty: 'غرامات / خصم',
    itemTotal: 'الإجمالي',
    printBtn: 'طباعة',
    excelBtn: 'Excel',
    exp1: 'كهرباء ومولد',
    exp2: 'مواد تنظيف',
    exp3: 'ضيافة واستقبال',
    incomeLabel: 'الإيرادات',
    expensesLabel: 'المصاريف',
    netLabel: 'الصافي',
    offlineBadge: 'دون اتصال',
    autoSyncLabel: 'مزامنة تلقائية عند عودة الإنترنت',
    queuedOp1: 'تسكين غرفة 102',
    queuedOp2: 'تسجيل مصروف يومي',
    queuedOp3: 'تحديث حالة التنظيف',
    syncedLabel: 'تمت المزامنة',
    dueTodayLabel: 'مستحقة اليوم',
    currency: 'د.ع',
    features: [
      {
        key: 'rooms',
        title: 'إدارة الغرف',
        desc: 'عرض جميع الغرف وتنظيمها ومتابعة حالاتها من واجهة واحدة.',
      },
      {
        key: 'bookings',
        title: 'إدارة الحجوزات',
        desc: 'تسجيل الحجوزات ومتابعتها وإدارة مواعيد الوصول والمغادرة.',
      },
      {
        key: 'guests',
        title: 'إدارة النزلاء',
        desc: 'تسجيل بيانات النزلاء والبحث عنهم والوصول إلى سجلاتهم بسهولة.',
      },
      {
        key: 'floors',
        title: 'إدارة الطوابق',
        desc: 'تنظيم الغرف حسب الطوابق والوصول السريع إلى غرف كل طابق.',
      },
      {
        key: 'services',
        title: 'خدمات الغرف',
        desc: 'متابعة طلبات الخدمات وحالات التنظيف والصيانة.',
      },
      {
        key: 'groups',
        title: 'إدارة الكروبات والشركات',
        desc: 'تنظيم المجموعات السياحية والحجوزات الجماعية وإدارة عمليات الإخلاء.',
      },
      {
        key: 'transfers',
        title: 'نقل النزلاء والحجوزات',
        desc: 'إمكانية نقل النزيل أو الحجز بين الغرف بسهولة.',
      },
      {
        key: 'reports',
        title: 'التقارير والفواتير',
        desc: 'إصدار التقارير وطباعة الفواتير ومتابعة العمليات.',
      },
      {
        key: 'expenses',
        title: 'إدارة المصاريف',
        desc: 'تسجيل المصاريف اليومية ومتابعة الحالة المالية للفندق.',
      },
      {
        key: 'offline',
        title: 'العمل دون إنترنت',
        desc: 'إمكانية مواصلة العمليات المدعومة دون اتصال، مع المزامنة التلقائية عند عودة الإنترنت.',
      },
    ],
  },
  en: {
    title: 'Discover RTM System Features',
    subtitle: 'Everything you need to manage your hotel from one place',
    skip: 'Skip',
    prev: 'Previous',
    next: 'Next',
    startSetup: 'Start Hotel Setup',
    demoHotel: 'Palm Hotel',
    demoGuest1: 'Ahmed Sami',
    demoGuest2: 'Sara Ali',
    demoCompany: 'Tigris Travel Co.',
    floor1: 'Floor 1',
    floor2: 'Floor 2',
    floor3: 'Floor 3',
    roomLabel: 'Room',
    nightsLabel: 'nights',
    passLabel: 'Guest Code',
    balanceLabel: 'Remaining',
    reqCleanLabel: 'Cleaning request',
    transferGuestBtn: 'Transfer Guest',
    transferResBtn: 'Transfer Booking',
    groupCheckoutBtn: 'Group Checkout',
    roomsCountSuffix: 'rooms',
    invoiceTitle: 'Stay Invoice',
    itemStay: '3-Night Stay',
    itemPenalty: 'Fines / Discount',
    itemTotal: 'Total',
    printBtn: 'Print',
    excelBtn: 'Excel',
    exp1: 'Electricity & Generator',
    exp2: 'Cleaning Supplies',
    exp3: 'Reception Hospitality',
    incomeLabel: 'Revenue',
    expensesLabel: 'Expenses',
    netLabel: 'Net',
    offlineBadge: 'Offline Mode',
    autoSyncLabel: 'Auto-sync when connection returns',
    queuedOp1: 'Check-in Room 102',
    queuedOp2: 'Daily expense logged',
    queuedOp3: 'Cleaning status updated',
    syncedLabel: 'Synced',
    dueTodayLabel: 'Due Today',
    currency: 'IQD',
    features: [
      {
        key: 'rooms',
        title: 'Room Management',
        desc: 'View, organize, and track all room statuses from one unified interface.',
      },
      {
        key: 'bookings',
        title: 'Reservation Management',
        desc: 'Record reservations, track check-in and check-out dates effortlessly.',
      },
      {
        key: 'guests',
        title: 'Guest Management',
        desc: 'Store guest details, search quickly, and access records anytime.',
      },
      {
        key: 'floors',
        title: 'Floor Management',
        desc: 'Group rooms by floor for instant access to any floor.',
      },
      {
        key: 'services',
        title: 'Room Services',
        desc: 'Track guest service requests, housekeeping, and maintenance tasks.',
      },
      {
        key: 'groups',
        title: 'Groups & Companies',
        desc: 'Organize tour groups, corporate bookings, and bulk checkouts.',
      },
      {
        key: 'transfers',
        title: 'Guest & Booking Transfers',
        desc: 'Move guests or reservations between rooms in seconds.',
      },
      {
        key: 'reports',
        title: 'Reports & Invoices',
        desc: 'Generate reports, print invoices, and monitor hotel operations.',
      },
      {
        key: 'expenses',
        title: 'Expense Tracking',
        desc: 'Record daily expenses and monitor your hotel financial summary.',
      },
      {
        key: 'offline',
        title: 'Offline Operation',
        desc: 'Continue supported tasks offline with automatic sync when back online.',
      },
    ],
  },
  ckb: {
    title: 'تواناکانی سیستەمی RTM بناسە',
    subtitle: 'هەموو ئەوەی بۆ بەڕێوەبردنی هۆتێلەکەت پێویستتە لە یەک شوێن',
    skip: 'پەڕاندن',
    prev: 'پێشوو',
    next: 'دواتر',
    startSetup: 'دەستپێکردنی ڕێکخستنی هۆتێل',
    demoHotel: 'هۆتێلی نەخیل',
    demoGuest1: 'ئەحمەد سامی',
    demoGuest2: 'سارا عەلی',
    demoCompany: 'کۆمپانیای دیجلە',
    floor1: 'نهۆمی یەکەم',
    floor2: 'نهۆمی دووەم',
    floor3: 'نهۆمی سێیەم',
    roomLabel: 'ژوور',
    nightsLabel: 'شەو',
    passLabel: 'کۆدی میوان',
    balanceLabel: 'ماوە',
    reqCleanLabel: 'داواکاری پاککردنەوە',
    transferGuestBtn: 'گواستنەوەی میوان',
    transferResBtn: 'گواستنەوەی حجز',
    groupCheckoutBtn: 'دەرکردنی گروپ',
    roomsCountSuffix: 'ژوور',
    invoiceTitle: 'وەسڵی مانەوە',
    itemStay: 'مانەوەی ٣ شەو',
    itemPenalty: 'سزا / داشکاندن',
    itemTotal: 'کۆی گشتی',
    printBtn: 'چاپکردن',
    excelBtn: 'Excel',
    exp1: 'کارەبا و مۆلیدە',
    exp2: 'کەرەستەی پاککردنەوە',
    exp3: 'میوانداری پێشوازی',
    incomeLabel: 'داهات',
    expensesLabel: 'خەرجییەکان',
    netLabel: 'پوختە',
    offlineBadge: 'بێ ئینتەرنێت',
    autoSyncLabel: 'هاوکاتکردنی خۆکار لە کاتی گەڕانەوەی ئینتەرنێت',
    queuedOp1: 'تۆمارکردنی ژووری 102',
    queuedOp2: 'تۆمارکردنی خەرجی ڕۆژانە',
    queuedOp3: 'نوێکردنەوەی باری پاککردنەوە',
    syncedLabel: 'هاوکاتکرا',
    dueTodayLabel: 'ئەمڕۆ کۆتایی دێت',
    currency: 'د.ع',
    features: [
      {
        key: 'rooms',
        title: 'بەڕێوەبردنی ژوورەکان',
        desc: 'بینینی هەموو ژوورەکان و بەدواداچوونی بارودۆخیان لە یەک ڕووکاردا.',
      },
      {
        key: 'bookings',
        title: 'بەڕێوەبردنی حجزەکان',
        desc: 'تۆمارکردنی حجز و بەدواداچوونی کاتی هاتن و ڕۆیشتن.',
      },
      {
        key: 'guests',
        title: 'بەڕێوەبردنی میوانان',
        desc: 'تۆمارکردنی زانیاری میوانان و گەڕان و گەیشتن بە تۆمارەکان بە ئاسانی.',
      },
      {
        key: 'floors',
        title: 'بەڕێوەبردنی نهۆمەکان',
        desc: 'ڕێکخستنی ژوورەکان بەپێی نهۆم و گەیشتنی خێرا بۆ هەر نهۆمێک.',
      },
      {
        key: 'services',
        title: 'خزمەتگوزاری ژوورەکان',
        desc: 'بەدواداچوونی داواکارییەکانی خزمەتگوزاری و پاککردنەوە و چاککردنەوە.',
      },
      {
        key: 'groups',
        title: 'گروپ و کۆمپانیاکان',
        desc: 'ڕێکخستنی گروپە گەشتیارییەکان و حجزی بەکۆمەڵ و دەرکردنیان.',
      },
      {
        key: 'transfers',
        title: 'گواستنەوەی میوان و حجز',
        desc: 'گواستنەوەی میوان یان حجز لە نێوان ژوورەکاندا بە ئاسانی.',
      },
      {
        key: 'reports',
        title: 'ڕاپۆرت و وەسڵەکان',
        desc: 'دەرکردنی ڕاپۆرت و چاپکردنی وەسڵ و بەدواداچوونی کارەکان.',
      },
      {
        key: 'expenses',
        title: 'بەڕێوەبردنی خەرجییەکان',
        desc: 'تۆمارکردنی خەرجییە ڕۆژانەکان و بەدواداچوونی باری دارایی هۆتێل.',
      },
      {
        key: 'offline',
        title: 'کارکردن بەبێ ئینتەرنێت',
        desc: 'بەردەوامبوون لە کارە پشتگیریکراوەکان و هاوکاتکردنی خۆکار لەگەڵ گەڕانەوەی هێڵ.',
      },
    ],
  },
  kmr: {
    title: 'شیانێن سیستەمێ RTM بناسە',
    subtitle: 'هەمی تشتێ بۆ ڕێڤەبرنا هوتێلا تە پێدڤی ل ئێک جهـ',
    skip: 'دەربازکرن',
    prev: 'بەری',
    next: 'پاش',
    startSetup: 'دەستپێکرنا ڕێکخستنا هوتێلێ',
    demoHotel: 'هوتێلا نەخیل',
    demoGuest1: 'ئەحمەد سامی',
    demoGuest2: 'سارا عەلی',
    demoCompany: 'کۆمپانیا دیجلە',
    floor1: 'قاتێ ئێکێ',
    floor2: 'قاتێ دووێ',
    floor3: 'قاتێ سێیێ',
    roomLabel: 'ژوور',
    nightsLabel: 'شەڤ',
    passLabel: 'کۆدێ مێهڤانی',
    balanceLabel: 'مائی',
    reqCleanLabel: 'داخوازیا پاقژکرنێ',
    transferGuestBtn: 'ڤەگوهاستنا مێهڤانی',
    transferResBtn: 'ڤەگوهاستنا حجزی',
    groupCheckoutBtn: 'دەرئێخستنا گروپی',
    roomsCountSuffix: 'ژوور',
    invoiceTitle: 'پسوولەیا مانێ',
    itemStay: 'مانا ٣ شەڤان',
    itemPenalty: 'سزا / داشکاندن',
    itemTotal: 'سەرجەم',
    printBtn: 'چاپکرن',
    excelBtn: 'Excel',
    exp1: 'کارەب و مۆلیدە',
    exp2: 'کەرەستێن پاقژکرنێ',
    exp3: 'پێشوازی و مێهڤانداری',
    incomeLabel: 'داهات',
    expensesLabel: 'خەرجی',
    netLabel: 'پاقژ',
    offlineBadge: 'بێ ئینتەرنێت',
    autoSyncLabel: 'هەڤگرتنا خۆکار دەمێ هێڵ دزڤڕیت',
    queuedOp1: 'تۆمارکرنا ژوور 102',
    queuedOp2: 'تۆمارکرنا خەرجیا ڕۆژانە',
    queuedOp3: 'نووکرنا ڕەوشا پاقژکرنێ',
    syncedLabel: 'هەڤگرتی',
    dueTodayLabel: 'ئەڤرۆ دووماهی',
    currency: 'د.ع',
    features: [
      {
        key: 'rooms',
        title: 'ڕێڤەبرنا ژووران',
        desc: 'دیتنا هەمی ژووران و ڕێکخستن و دویڤچوونا ڕەوشا وان ل ئێک جهی.',
      },
      {
        key: 'bookings',
        title: 'ڕێڤەبرنا حجزان',
        desc: 'تۆمارکرن و دویڤچوونا حجزان و ڕێکەفتێن هاتن و دەرکەفتنێ.',
      },
      {
        key: 'guests',
        title: 'ڕێڤەبرنا مێهڤانان',
        desc: 'تۆمارکرنا پێزانینێن مێهڤانان و لێگەڕیان و گەهشتن ب تۆمارێن وان ب ساناهی.',
      },
      {
        key: 'floors',
        title: 'ڕێڤەبرنا قاتان',
        desc: 'ڕێکخستنا ژووران ب قاتان و گەهشتنا ب لەز بۆ هەر قاتەکێ.',
      },
      {
        key: 'services',
        title: 'خزمەتگوزاریا ژووران',
        desc: 'دویڤچوونا داخوازێن خزمەتگوزاری و پاقژکرن و چاککرنێ.',
      },
      {
        key: 'groups',
        title: 'گروپ و کۆمپانی',
        desc: 'ڕێکخستنا گروپێن گەشتیاری و حجزێن ب کۆم و دەرئێخستن.',
      },
      {
        key: 'transfers',
        title: 'ڤەگوهاستنا مێهڤان و حجزان',
        desc: 'ڤەگوهاستنا مێهڤانی یان حجزی د ناڤبەرا ژووران دا ب ساناهی.',
      },
      {
        key: 'reports',
        title: 'ڕاپۆرت و پسوولە',
        desc: 'دەرئێخستنا ڕاپۆرتان و چاپکرنا پسوولەیان و دویڤچوونا کاران.',
      },
      {
        key: 'expenses',
        title: 'ڕێڤەبرنا خەرجیان',
        desc: 'تۆمارکرنا خەرجیێن ڕۆژانە و دویڤچوونا ڕەوشا دارایی یا هوتێلێ.',
      },
      {
        key: 'offline',
        title: 'کارکرن بێ ئینتەرنێت',
        desc: 'بەردەوامبوون د کارێن پشتەڤانیکری دا بێ هێڵ، دگەل هەڤگرتنا خۆکار.',
      },
    ],
  },
};

const FEATURE_ICONS: Record<FeatureKey, React.ReactNode> = {
  rooms: <LayoutGrid className="w-5 h-5" />,
  bookings: <Bookmark className="w-5 h-5" />,
  guests: <Users className="w-5 h-5" />,
  floors: <Layers className="w-5 h-5" />,
  services: <Sparkles className="w-5 h-5" />,
  groups: <Briefcase className="w-5 h-5" />,
  transfers: <ArrowLeftRight className="w-5 h-5" />,
  reports: <Printer className="w-5 h-5" />,
  expenses: <Receipt className="w-5 h-5" />,
  offline: <CloudOff className="w-5 h-5" />,
};

interface HotelSetupShowcaseProps {
  onComplete: () => void;
}

export const HotelSetupShowcase: React.FC<HotelSetupShowcaseProps> = ({ onComplete }) => {
  const { lang, isRtl, trStatus, trType } = useI18n();
  const copy = SHOWCASE_COPY[lang];
  const [step, setStep] = useState(0);

  const total = copy.features.length;
  const activeFeature = copy.features[step];
  const isLast = step === total - 1;
  const progressPct = Math.round(((step + 1) / total) * 100);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setStep((prev) => (isRtl ? Math.max(0, prev - 1) : Math.min(total - 1, prev + 1)));
      } else if (e.key === 'ArrowLeft') {
        setStep((prev) => (isRtl ? Math.min(total - 1, prev + 1) : Math.max(0, prev - 1)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isRtl, total]);

  const renderPreview = (key: FeatureKey) => {
    switch (key) {
      case 'rooms':
        return (
          <div className="space-y-2.5 w-full">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { dot: 'bg-emerald-500', label: trStatus('متاحة'), val: 12 },
                { dot: 'bg-rose-500', label: trStatus('مشغولة'), val: 6 },
                { dot: 'bg-amber-400', label: trStatus('محجوزة'), val: 2 },
                { dot: 'bg-sky-500', label: trStatus('تحت التنظيف'), val: 1 },
              ].map((s) => (
                <span
                  key={s.label}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-[var(--theme-border-soft)] bg-[var(--app-surface)] text-[10px] font-bold"
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
                  <span>{s.label}</span>
                  <span className="font-extrabold tabular-nums">{s.val}</span>
                </span>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="room-card p-2.5 text-start">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-extrabold text-xs tabular-nums">
                    {copy.roomLabel} 101
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-extrabold">
                    {trStatus('متاحة')}
                  </span>
                </div>
                <div className="text-[10px] text-[var(--theme-text-muted)]">{trType('مزدوجة')}</div>
              </div>
              <div className="room-card occupied p-2.5 text-start">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-extrabold text-xs tabular-nums">
                    {copy.roomLabel} 102
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-extrabold">
                    {trStatus('مشغولة')}
                  </span>
                </div>
                <div className="text-[10px] font-bold truncate">{copy.demoGuest1}</div>
              </div>
              <div className="room-card reserved p-2.5 text-start">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-extrabold text-xs tabular-nums">
                    {copy.roomLabel} 103
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-extrabold">
                    {trStatus('محجوزة')}
                  </span>
                </div>
                <div className="text-[10px] text-[var(--theme-text-muted)] truncate">
                  {copy.demoGuest2}
                </div>
              </div>
              <div className="room-card cleaning p-2.5 text-start">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-extrabold text-xs tabular-nums">
                    {copy.roomLabel} 104
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[9px] font-extrabold">
                    {trStatus('تحت التنظيف')}
                  </span>
                </div>
                <div className="text-[10px] text-[var(--theme-text-muted)]">{trType('مفردة')}</div>
              </div>
            </div>
          </div>
        );

      case 'bookings':
        return (
          <div className="space-y-2.5 w-full">
            <div className="room-card reserved p-3 space-y-2 text-start">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-extrabold text-sm tabular-nums">
                  <Bookmark className="w-4 h-4 text-amber-500" />
                  <span>{copy.roomLabel} 204</span>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                  {trStatus('محجوزة')}
                </span>
              </div>
              <div className="text-xs font-extrabold">{copy.demoGuest2}</div>
              <div className="hotel-subtle-box p-2 flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-[var(--theme-accent-primary)]" />
                  2026-05-10 {isRtl ? '←' : '→'} 2026-05-14
                </span>
                <span className="text-[var(--theme-text-muted)]">4 {copy.nightsLabel}</span>
              </div>
            </div>
            <div className="hotel-subtle-box p-2.5 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                {copy.roomLabel} 105
              </span>
              <span className="due-checkout-pill is-today">
                <span>{copy.dueTodayLabel}</span>
              </span>
            </div>
          </div>
        );

      case 'guests':
        return (
          <div className="space-y-2.5 w-full">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--theme-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2" />
              <div className="hotel-input w-full ps-8 pe-3 py-1.5 text-xs font-semibold truncate">
                {copy.demoGuest1}
              </div>
            </div>
            <div className="card-custom p-3 space-y-2 text-start">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-[var(--theme-accent-primary)]/15 text-[var(--theme-accent-primary)] flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-extrabold text-xs truncate">{copy.demoGuest1}</div>
                    <div
                      className="text-[10px] text-[var(--theme-text-muted)] inline-flex items-center gap-1 tabular-nums"
                      dir="ltr"
                    >
                      <Phone className="w-3 h-3" />
                      0750 000 0000
                    </div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-extrabold tabular-nums">
                  {copy.roomLabel} 102
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-[var(--theme-border-soft)] text-[11px]">
                <div className="hotel-subtle-box px-2 py-1.5 flex items-center justify-between">
                  <span className="text-[var(--theme-text-muted)] font-semibold">{copy.passLabel}</span>
                  <span className="font-extrabold inline-flex items-center gap-1 tabular-nums">
                    <KeyRound className="w-3 h-3 text-[var(--theme-accent-primary)]" />
                    4821
                  </span>
                </div>
                <div className="hotel-subtle-box px-2 py-1.5 flex items-center justify-between">
                  <span className="text-[var(--theme-text-muted)] font-semibold">
                    {copy.balanceLabel}
                  </span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    0 {copy.currency}
                  </span>
                </div>
              </div>
            </div>
          </div>
        );

      case 'floors':
        return (
          <div className="space-y-1.5 w-full">
            <div className="rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)] px-3 py-2 flex items-center justify-between text-xs font-extrabold">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--theme-accent-primary)]" />
                {copy.floor1} (8)
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--theme-text-muted)]" />
            </div>
            <div className="rounded-xl border border-[var(--theme-accent-primary)] bg-[var(--app-surface)] overflow-hidden shadow-sm">
              <div className="px-3 py-2 bg-[var(--theme-surface-light)] flex items-center justify-between text-xs font-extrabold">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[var(--theme-accent-primary)]" />
                  {copy.floor2} (6)
                </span>
                <ChevronUp className="w-3.5 h-3.5 text-[var(--theme-accent-primary)]" />
              </div>
              <div className="border-t border-[var(--theme-border-soft)] p-2 grid grid-cols-3 gap-1.5">
                {[
                  { n: '201', cls: '' },
                  { n: '202', cls: 'occupied' },
                  { n: '203', cls: 'cleaning' },
                ].map((rm) => (
                  <div
                    key={rm.n}
                    className={`room-card ${rm.cls} py-1.5 px-2 text-center font-extrabold text-[11px] tabular-nums`}
                  >
                    {rm.n}
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)] px-3 py-2 flex items-center justify-between text-xs font-extrabold">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--theme-accent-primary)]" />
                {copy.floor3} (4)
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--theme-text-muted)]" />
            </div>
          </div>
        );

      case 'services':
        return (
          <div className="space-y-2 w-full">
            <div className="room-card cleaning p-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-extrabold">
                <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                {copy.roomLabel} 108
              </span>
              <span className="px-2 py-0.5 rounded-md bg-sky-600 text-white text-[10px] font-extrabold">
                {trStatus('تحت التنظيف')}
              </span>
            </div>
            <div className="room-card maintenance p-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-extrabold">
                <Wrench className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                {copy.roomLabel} 203
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-600 text-white text-[10px] font-extrabold">
                {trStatus('تحت الصيانة')}
              </span>
            </div>
            <div className="card-custom p-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-extrabold">
                <BellRing className="w-4 h-4 text-amber-500" />
                {copy.roomLabel} 102
              </span>
              <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                {copy.reqCleanLabel}
              </span>
            </div>
          </div>
        );

      case 'groups':
        return (
          <div className="space-y-2.5 w-full">
            <div className="card-custom p-3 space-y-2.5 text-start">
              <div className="flex items-center justify-between gap-2">
                <span className="group-badge-pill">
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>{copy.demoCompany}</span>
                </span>
                <span className="text-[11px] font-extrabold text-[var(--theme-text-muted)] tabular-nums">
                  5 {copy.roomsCountSuffix}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['101', '102', '103', '104', '105'].map((n) => (
                  <span
                    key={n}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/12 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] font-extrabold tabular-nums"
                  >
                    {n}
                  </span>
                ))}
              </div>
              <div className="pt-2 border-t border-[var(--theme-border-soft)] flex justify-end">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold">
                  <UserMinus className="w-3 h-3" />
                  {copy.groupCheckoutBtn}
                </span>
              </div>
            </div>
          </div>
        );

      case 'transfers':
        return (
          <div className="space-y-2.5 w-full">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="room-card occupied p-2.5 text-center">
                <div className="text-[11px] font-extrabold tabular-nums">{copy.roomLabel} 104</div>
                <div className="text-[10px] font-bold truncate mt-0.5">{copy.demoGuest1}</div>
              </div>
              <span className="w-9 h-9 rounded-full bg-[var(--theme-accent-primary)] text-white flex items-center justify-center shadow-sm shrink-0">
                <ArrowLeftRight className="w-4 h-4" />
              </span>
              <div className="room-card p-2.5 text-center">
                <div className="text-[11px] font-extrabold tabular-nums">{copy.roomLabel} 208</div>
                <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {trStatus('متاحة')}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="hotel-subtle-box px-2.5 py-1.5 text-center text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-[var(--theme-accent-primary)]" />
                {copy.transferGuestBtn}
              </div>
              <div className="hotel-subtle-box px-2.5 py-1.5 text-center text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5">
                <Bookmark className="w-3.5 h-3.5 text-amber-500" />
                {copy.transferResBtn}
              </div>
            </div>
          </div>
        );

      case 'reports':
        return (
          <div className="card-custom p-3 space-y-2 w-full text-start">
            <div className="flex items-center justify-between border-b border-[var(--theme-border-soft)] pb-1.5">
              <div>
                <div className="text-xs font-extrabold">{copy.demoHotel}</div>
                <div className="text-[10px] text-[var(--theme-text-muted)]">
                  {copy.invoiceTitle} • {copy.roomLabel} 201
                </div>
              </div>
              <DoorOpen className="w-4 h-4 text-[var(--theme-accent-primary)]" />
            </div>
            <div className="space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-[var(--theme-text-muted)]">{copy.itemStay}</span>
                <span className="font-bold">150,000 {copy.currency}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--theme-text-muted)]">{copy.itemPenalty}</span>
                <span className="font-bold">0 {copy.currency}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-[var(--theme-border-soft)] font-extrabold">
                <span>{copy.itemTotal}</span>
                <span className="text-[var(--theme-accent-primary)]">150,000 {copy.currency}</span>
              </div>
            </div>
            <div className="flex gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--theme-accent-primary)]/12 text-[var(--theme-accent-primary)] text-[10px] font-extrabold">
                <Printer className="w-3 h-3" />
                {copy.printBtn}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                <FileSpreadsheet className="w-3 h-3" />
                {copy.excelBtn}
              </span>
            </div>
          </div>
        );

      case 'expenses':
        return (
          <div className="space-y-2 w-full">
            <div className="card-custom p-2.5 space-y-1.5 text-[11px]">
              {[
                { name: copy.exp1, val: '45,000' },
                { name: copy.exp2, val: '18,000' },
                { name: copy.exp3, val: '12,000' },
              ].map((e) => (
                <div
                  key={e.name}
                  className="flex items-center justify-between py-0.5 border-b last:border-b-0 border-[var(--theme-border-soft)]"
                >
                  <span className="font-bold truncate">{e.name}</span>
                  <span className="font-extrabold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                    -{e.val} {copy.currency}
                  </span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] tabular-nums">
              <div className="hotel-subtle-box py-1.5 px-1">
                <div className="text-[var(--theme-text-muted)] font-semibold">
                  {copy.incomeLabel}
                </div>
                <div className="font-extrabold text-emerald-600 dark:text-emerald-400">320,000</div>
              </div>
              <div className="hotel-subtle-box py-1.5 px-1">
                <div className="text-[var(--theme-text-muted)] font-semibold">
                  {copy.expensesLabel}
                </div>
                <div className="font-extrabold text-rose-600 dark:text-rose-400">75,000</div>
              </div>
              <div className="hotel-subtle-box py-1.5 px-1">
                <div className="text-[var(--theme-text-muted)] font-semibold">{copy.netLabel}</div>
                <div className="font-extrabold text-[var(--theme-accent-primary)]">245,000</div>
              </div>
            </div>
          </div>
        );

      case 'offline':
        return (
          <div className="space-y-2 w-full">
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/12 px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-extrabold text-amber-800 dark:text-amber-200">
                <CloudOff className="w-4 h-4" />
                {copy.offlineBadge}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--theme-text-muted)]">
                <RefreshCw className="w-3 h-3" />
                <Wifi className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              </span>
            </div>
            <div className="card-custom p-2.5 space-y-1.5 text-[11px]">
              {[copy.queuedOp1, copy.queuedOp2, copy.queuedOp3].map((op) => (
                <div key={op} className="flex items-center justify-between gap-2">
                  <span className="font-bold truncate">{op}</span>
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {copy.syncedLabel}
                  </span>
                </div>
              ))}
            </div>
            <div className="text-[10px] text-center font-bold text-[var(--theme-text-muted)]">
              {copy.autoSyncLabel}
            </div>
          </div>
        );
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-3 pb-8 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h3 className="text-xl sm:text-2xl font-extrabold text-[var(--theme-heading)] mb-0">
            {copy.title}
          </h3>
          <p className="text-xs sm:text-sm font-semibold text-[var(--theme-text-muted)] mb-0">
            {copy.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onComplete}
          className="px-3 py-1.5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)] hover:bg-[var(--theme-surface-light)] text-xs font-bold text-[var(--theme-text-muted)] shrink-0 cursor-pointer transition"
        >
          {copy.skip}
        </button>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-extrabold text-[var(--theme-text-muted)] tabular-nums">
          <span>
            {step + 1} / {total}
          </span>
          <span>{progressPct}%</span>
        </div>
        <div className="h-2 w-full rounded-full bg-[var(--theme-border-soft)] overflow-hidden">
          <div
            className={`h-full rounded-full bg-[var(--theme-accent-primary)] transition-[width] duration-300 ${
              [
                'w-[10%]',
                'w-[20%]',
                'w-[30%]',
                'w-[40%]',
                'w-[50%]',
                'w-[60%]',
                'w-[70%]',
                'w-[80%]',
                'w-[90%]',
                'w-full',
              ][step] || 'w-[10%]'
            }`}
          />
        </div>
      </div>

      {/* Active Feature Card */}
      <div className="card-custom p-4 sm:p-5 space-y-4">
        {/* Live Miniature UI Preview matching RTM's actual design system */}
        <div className="rounded-2xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] p-3.5 sm:p-4 min-h-[210px] sm:min-h-[225px] flex items-center justify-center">
          {renderPreview(activeFeature.key)}
        </div>

        {/* Title & Description */}
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[var(--theme-accent-primary)]/12 text-[var(--theme-accent-primary)] flex items-center justify-center shrink-0">
            {FEATURE_ICONS[activeFeature.key]}
          </span>
          <div className="min-w-0 space-y-1">
            <h4 className="text-base sm:text-lg font-extrabold text-[var(--theme-text-main)] mb-0">
              {activeFeature.title}
            </h4>
            <p className="text-xs sm:text-sm font-semibold text-[var(--theme-text-muted)] leading-relaxed mb-0">
              {activeFeature.desc}
            </p>
          </div>
        </div>
      </div>

      {/* Quick Step Selector */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {copy.features.map((feat, idx) => {
          const active = idx === step;
          return (
            <button
              key={feat.key}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={feat.title}
              title={feat.title}
              className={`w-7 h-7 rounded-lg text-[11px] font-extrabold tabular-nums transition cursor-pointer ${
                active
                  ? 'bg-[var(--theme-accent-primary)] text-white shadow-sm'
                  : idx < step
                    ? 'bg-[var(--theme-accent-primary)]/20 text-[var(--theme-accent-primary)] border border-[var(--theme-accent-primary)]/30'
                    : 'bg-[var(--app-surface)] text-[var(--theme-text-muted)] border border-[var(--theme-border-soft)] hover:border-[var(--theme-border-accent)]'
              }`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-[var(--theme-border-accent)] bg-[var(--app-surface)] text-[var(--theme-text-main)] text-xs sm:text-sm font-extrabold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
        >
          {isRtl ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
          <span>{copy.prev}</span>
        </button>

        {isLast ? (
          <button
            type="button"
            onClick={onComplete}
            className="btn-grad-primary flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-extrabold cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{copy.startSetup}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(total - 1, s + 1))}
            className="btn-grad-primary inline-flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-extrabold cursor-pointer"
          >
            <span>{copy.next}</span>
            {isRtl ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
          </button>
        )}
      </div>
    </div>
  );
};
