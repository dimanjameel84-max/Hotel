/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeftRight,
  BedDouble,
  Bookmark,
  Briefcase,
  Check,
  Clock,
  Copy,
  DoorOpen,
  LayoutGrid,
  LogOut,
  Map as MapIcon,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserMinus,
  Wrench,
} from 'lucide-react';
import { AdminConsole } from './components/AdminConsole';
import {
  ArchivedGroupsModal,
  CompanyGroupReportModal,
  GroupCheckoutModal,
  HotelMapModal,
  TransferGuestModal,
  TransferReservationModal,
} from './components/DashboardModals';
import { DeveloperModal } from './components/DeveloperModal';
import { PrintSheet, type PrintPayload } from './components/PrintSheet';
import { PublicHomeView } from './components/PublicHomeView';
import { RoomDetailModal } from './components/RoomDetailModal';
import {
  AlertModal,
  type AlertState,
  OfflineIndicator,
  SystemFooter,
  ThemeSwitcherButton,
} from './components/ShellComponents';
import { api, authHelpers, clearAuthToken, setAuthToken, setOnSessionExpired } from './lib/api';
import {
  computeStoredRoomPricing,
  extractFriendlyErrorMessage,
  getEffectiveLogoSrc,
  getLocalTodayIso,
  getRoomDueStatus,
  PROGRAM_ICON_URL,
  SoundFX,
} from './lib/utils';
import type {
  AppStateResponse,
  ColorTheme,
  HotelBrandInfo,
  PublicRoomData,
  PublicStateResponse,
  RoomData,
  UndoSnapshotPayload,
  UserRole,
} from './types';

type AppView = 'loading' | 'setup' | 'public' | 'login' | 'expired' | 'dashboard' | 'admin';
type StatusFilter =
  | 'ALL'
  | 'AVAILABLE'
  | 'OCCUPIED'
  | 'RESERVED'
  | 'CLEANING'
  | 'MAINTENANCE'
  | 'DUE_CHECKOUT';

const THEME_STORAGE_KEY = 'rtm_hotel_theme';
const ROOM_TYPES_LIST = ['مفردة', 'مزدوجة', 'ثلاثية', 'رباعية', 'غرفة وصالة', 'غرفتين وصالة', 'VIP'];
const FIREBASE_SETUP_PROMPT =
  'أنشئ واربط مشروع وقاعدة بيانات Firebase جديدة لهذا الحساب بدلاً من الموجودة في firebase-applet-config.json وانشر firestore.rules';

export default function App() {
  const [view, setView] = useState<AppView>('loading');
  const [publicState, setPublicState] = useState<PublicStateResponse | null>(null);
  const [appState, setAppState] = useState<AppStateResponse | null>(null);
  const [currentUser, setCurrentUser] = useState<{ role: UserRole; name: string } | null>(null);
  const [expiredMessage, setExpiredMessage] = useState('');

  const [theme, setTheme] = useState<ColorTheme>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY) as ColorTheme | null;
      if (saved === 'navy' || saved === 'warm' || saved === 'dark') return saved;
    } catch {
      // ignore storage restrictions
    }
    return 'navy';
  });

  const [alert, setAlert] = useState<AlertState>({
    open: false,
    title: '',
    message: '',
    tone: 'info',
  });

  // Setup state (matches Index.html 7 fields + optional Play package)
  const [setupHotelName, setSetupHotelName] = useState('');
  const [setupHotelAddress, setSetupHotelAddress] = useState('');
  const [setupHotelPhone1, setSetupHotelPhone1] = useState('');
  const [setupHotelPhone2, setSetupHotelPhone2] = useState('');
  const [setupHotelPhone3, setSetupHotelPhone3] = useState('');
  const [setupHotelPhone, setSetupHotelPhone] = useState('');
  const [setupHotelEmail, setSetupHotelEmail] = useState('');
  const [setupAdminPass, setSetupAdminPass] = useState('');
  const [promptCopied, setPromptCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  // Login state
  const [loginUser, setLoginUser] = useState('__ADMIN__');
  const [loginPass, setLoginPass] = useState('');
  const [googleAuth, setGoogleAuth] = useState<{
    signedIn: boolean;
    email: string;
    authorized: boolean;
  }>({ signedIn: false, email: '', authorized: false });

  // Developer portal
  const [showDevModal, setShowDevModal] = useState(false);

  // Dashboard filters & modals
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [roomTypeFilter, setRoomTypeFilter] = useState('ALL');
  const [selectedRoom, setSelectedRoom] = useState<RoomData | null>(null);
  const [undoItem, setUndoItem] = useState<{ payload: UndoSnapshotPayload; label: string } | null>(
    null
  );

  const [showTransferGuest, setShowTransferGuest] = useState(false);
  const [showTransferRes, setShowTransferRes] = useState(false);
  const [showGroupCheckout, setShowGroupCheckout] = useState(false);
  const [showHotelMap, setShowHotelMap] = useState(false);
  const [showGroupReport, setShowGroupReport] = useState(false);
  const [showArchivedGroups, setShowArchivedGroups] = useState(false);

  // Print sheet
  const [printPayload, setPrintPayload] = useState<PrintPayload | null>(null);

  const showAlert = useCallback(
    (
      title: string,
      message: string,
      tone: 'info' | 'success' | 'warn' | 'error',
      onClose?: () => void
    ) => {
      SoundFX.playMessage();
      setAlert({
        open: true,
        title,
        message: extractFriendlyErrorMessage(message, message),
        tone,
        onClose,
      });
    },
    []
  );

  // Sync theme to both data-theme and data-color-theme (matching Index.html)
  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    document.body.setAttribute('data-color-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const refreshGoogleAuth = useCallback(async () => {
    try {
      const st = await authHelpers.getCurrentGoogleAuthStatus();
      setGoogleAuth({
        signedIn: st.signedIn,
        email: st.email,
        authorized: st.authorized,
      });
    } catch {
      setGoogleAuth({ signedIn: false, email: '', authorized: false });
    }
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const [pub, gStatus] = await Promise.all([
        api.getPublicState(),
        authHelpers.getCurrentGoogleAuthStatus().catch(() => ({
          signedIn: false,
          uid: '',
          email: '',
          displayName: '',
          authorized: false,
        })),
      ]);
      setGoogleAuth({
        signedIn: gStatus.signedIn,
        email: gStatus.email,
        authorized: gStatus.authorized,
      });
      setPublicState(pub);
      if (pub.isExpired) {
        setExpiredMessage(
          pub.message || 'انتهت صلاحية تفعيل النظام. يرجى مراجعة المطور لتجديد الترخيص.'
        );
        setView('expired');
      } else if (!pub.isSetup) {
        setView('setup');
      } else {
        setView('public');
      }
    } catch {
      setView('public');
    }
  }, []);

  useEffect(() => {
    setOnSessionExpired(() => {
      setCurrentUser(null);
      setAppState(null);
      setSelectedRoom(null);
      setShowTransferGuest(false);
      setShowTransferRes(false);
      setShowGroupCheckout(false);
      setShowHotelMap(false);
      setShowGroupReport(false);
      setShowArchivedGroups(false);
      loadBootstrap();
      showAlert('انتهت الجلسة', 'انتهت مدة صلاحية الجلسة، يرجى تسجيل الدخول من جديد.', 'warn');
    });
    loadBootstrap();
  }, [loadBootstrap, showAlert]);

  const handleTriggerPrint = useCallback((payload: PrintPayload) => {
    const modeClass =
      payload.kind === 'hotel_map'
        ? 'printing-hotel-status-a4'
        : payload.kind === 'checkout_report' || payload.kind === 'group_report'
          ? 'printing-revenue-table'
          : '';
    document.body.classList.remove('printing-hotel-status-a4', 'printing-revenue-table');
    if (modeClass) document.body.classList.add(modeClass);
    setPrintPayload(payload);
    const cleanup = () => {
      document.body.classList.remove('printing-hotel-status-a4', 'printing-revenue-table');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 150);
  }, []);

  const handleStateUpdated = useCallback((next: AppStateResponse) => {
    setAppState(next);
    setSelectedRoom((prevRoom) =>
      prevRoom ? next.rooms.find((r) => r.rowIndex === prevRoom.rowIndex) || null : null
    );
    const nextPublicRooms: PublicRoomData[] = (next.rooms || [])
      .filter((r) => String(r.status || 'متاحة').trim() === 'متاحة')
      .map((r) => ({
        id: r.id,
        number: r.number,
        type: r.type,
        beds: r.beds,
        status: 'متاحة',
        hasBooking: r.hasBooking,
        images: r.images || [],
      }));

    setPublicState((prev) =>
      prev
        ? {
            ...prev,
            hotelName: next.hotelName,
            hotelPhone: next.hotelPhone,
            hotelPhone1: next.hotelPhone1,
            hotelPhone2: next.hotelPhone2,
            hotelPhone3: next.hotelPhone3,
            hotelPhones: next.hotelPhones,
            hotelAddress: next.hotelAddress,
            hotelEmail: next.hotelEmail,
            hotelMapUrl: next.hotelMapUrl,
            hotelLogo: next.hotelLogo,
            appIcon: PROGRAM_ICON_URL,
            hotelBarcode: next.hotelBarcode,
            hotelLocationQr: next.hotelLocationQr,
            carouselTexts: next.carouselTexts,
            carouselImages: next.carouselImages,
            employees: next.employees,
            rooms: nextPublicRooms,
          }
        : null
    );
  }, []);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupHotelName.trim() || !setupAdminPass.trim()) {
      return showAlert('تنبيه', 'يرجى إكمال اسم الفندق ورمز المدير.', 'warn');
    }
    setBusy(true);
    try {
      const res = await api.setupHotel({
        hotelName: setupHotelName.trim(),
        adminPass: setupAdminPass.trim(),
        hotelPhone: setupHotelPhone.trim(),
        hotelPhone1: setupHotelPhone1.trim(),
        hotelPhone2: setupHotelPhone2.trim(),
        hotelPhone3: setupHotelPhone3.trim(),
        hotelAddress: setupHotelAddress.trim(),
        hotelEmail: setupHotelEmail.trim(),
        packageName: 'com.rtm.hotel',
      });
      setAuthToken(res.token);
      setCurrentUser({ role: res.role, name: res.name });
      setAppState(res.data);
      await refreshGoogleAuth();
      SoundFX.playOperation();
      setView('admin');
      showAlert(
        'مرحباً بكم',
        'تم تفعيل النظام وحفظ إعدادات الفندق في السحابة مع فترة صلاحية مبدئية لمدة 15 يوماً.',
        'success'
      );
    } catch (err) {
      showAlert('خطأ', extractFriendlyErrorMessage(err, 'تعذر تفعيل النظام.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyFirebasePrompt = async () => {
    try {
      await navigator.clipboard.writeText(FIREBASE_SETUP_PROMPT);
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 2500);
    } catch {
      showAlert('تنبيه', 'يرجى نسخ النص يدوياً من المربع الظاهر.', 'info');
    }
  };

  const handleGoogleConnect = async (switchAccount = false) => {
    setBusy(true);
    try {
      if (switchAccount) {
        const res = await authHelpers.switchGoogleAccount();
        setGoogleAuth({ signedIn: true, email: res.email, authorized: res.authorized });
      } else {
        await authHelpers.ensureGoogleSignedIn();
        await refreshGoogleAuth();
      }
      SoundFX.playOperation();
    } catch (err) {
      showAlert(
        'تعذر تسجيل الدخول بـ Google',
        extractFriendlyErrorMessage(err, 'لم تكتمل عملية تسجيل الدخول بحساب Google.'),
        'warn'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginPass.trim()) return showAlert('تنبيه', 'أدخل الرمز السري.', 'warn');
    setBusy(true);
    try {
      const res = await api.login(loginUser, loginPass);
      if (res.expired) {
        setExpiredMessage(res.message || 'انتهت صلاحية الترخيص.');
        setView('expired');
        return;
      }
      if (res.success && res.token && res.role && res.name) {
        setAuthToken(res.token);
        setCurrentUser({ role: res.role, name: res.name });
        setLoginPass('');
        const state = await api.getState();
        if (state.isExpired) {
          setExpiredMessage(state.message || 'انتهت صلاحية الترخيص.');
          setView('expired');
          return;
        }
        setAppState(state);
        SoundFX.playOperation();
        setView(res.role === 'ADMIN' ? 'admin' : 'dashboard');
      }
    } catch (err) {
      showAlert(
        'خطأ تسجيل الدخول',
        extractFriendlyErrorMessage(err, 'تحقق من الرمز السري.'),
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    clearAuthToken();
    setCurrentUser(null);
    setAppState(null);
    setUndoItem(null);
    await loadBootstrap();
  };

  const handleUndoLast = async () => {
    if (!undoItem) return;
    setBusy(true);
    try {
      const next = await api.restoreUndoSnapshot(undoItem.payload);
      SoundFX.playOperation();
      handleStateUpdated(next);
      setUndoItem(null);
      showAlert('تم التراجع', 'تم استرجاع الحالة السابقة للغرف بنجاح.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر التراجع.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const brand: HotelBrandInfo = useMemo(
    () => ({
      hotelName: appState?.hotelName || publicState?.hotelName || 'نظام إدارة الفنادق',
      hotelPhone: appState?.hotelPhone || publicState?.hotelPhone || '',
      hotelPhone1: appState?.hotelPhone1 || publicState?.hotelPhone1,
      hotelPhone2: appState?.hotelPhone2 || publicState?.hotelPhone2,
      hotelPhone3: appState?.hotelPhone3 || publicState?.hotelPhone3,
      hotelPhones: appState?.hotelPhones || publicState?.hotelPhones,
      hotelAddress: appState?.hotelAddress || publicState?.hotelAddress,
      hotelEmail: appState?.hotelEmail || publicState?.hotelEmail,
      hotelMapUrl: appState?.hotelMapUrl || publicState?.hotelMapUrl,
      hotelLogo: getEffectiveLogoSrc(appState || publicState),
      appIcon: PROGRAM_ICON_URL,
      hotelBarcode: appState?.hotelBarcode || publicState?.hotelBarcode,
      hotelLocationQr: appState?.hotelLocationQr || publicState?.hotelLocationQr,
    }),
    [appState, publicState]
  );

  // Filtered rooms on Dashboard (1:1 Index.html filter logic including "Available only" for roomTypeFilter)
  const rooms = appState?.rooms || [];
  const todayIso = getLocalTodayIso();

  const stats = useMemo(() => {
    const total = rooms.length;
    const occupied = rooms.filter((r) => String(r.status || '').trim() === 'مشغولة').length;
    const cleaning = rooms.filter((r) => String(r.status || '').trim() === 'تحت التنظيف').length;
    const maintenance = rooms.filter((r) => String(r.status || '').trim() === 'تحت الصيانة').length;
    const available = rooms.filter((r) => String(r.status || 'متاحة').trim() === 'متاحة').length;
    const reserved = rooms.filter((r) => r.hasBooking).length;
    const dueRows = rooms
      .map((r) => getRoomDueStatus(r, todayIso))
      .filter((d): d is 'today' | 'overdue' => Boolean(d));
    const dueCheckout = dueRows.length;
    const overdueCount = dueRows.filter((d) => d === 'overdue').length;
    const dueTodayCount = dueRows.filter((d) => d === 'today').length;
    return {
      total,
      available,
      occupied,
      reserved,
      cleaning,
      maintenance,
      dueCheckout,
      overdueCount,
      dueTodayCount,
    };
  }, [rooms, todayIso]);

  const companiesList = useMemo(
    () => Array.from(new Set(rooms.map((r) => String(r.companyName || '').trim()).filter(Boolean))),
    [rooms]
  );

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rooms.filter((r) => {
      const st = String(r.status || 'متاحة').trim();
      const isOcc = st === 'مشغولة';
      const isClean = st === 'تحت التنظيف';
      const isMaint = st === 'تحت الصيانة';
      const isAvail = st === 'متاحة';
      const isRes = r.hasBooking;
      const dueSt = getRoomDueStatus(r, todayIso);

      if (!q) {
        if (statusFilter === 'AVAILABLE' && !isAvail) return false;
        if (statusFilter === 'OCCUPIED' && !isOcc) return false;
        if (statusFilter === 'RESERVED' && !isRes) return false;
        if (statusFilter === 'CLEANING' && !isClean) return false;
        if (statusFilter === 'MAINTENANCE' && !isMaint) return false;
        if (statusFilter === 'DUE_CHECKOUT' && !dueSt) return false;
      }

      if (companyFilter !== 'ALL' && String(r.companyName || '').trim() !== companyFilter) {
        return false;
      }
      // Match Index.html: when roomTypeFilter !== 'ALL', filter available rooms of that type
      if (
        roomTypeFilter !== 'ALL' &&
        (String(r.type || '').trim() !== roomTypeFilter || !isAvail)
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${r.number} ${r.type} ${r.guestName} ${r.companyName} ${r.phone} ${r.bookingCustomer} ${r.bookingPhone} ${st}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rooms, searchQuery, statusFilter, companyFilter, roomTypeFilter, todayIso]);

  const activeHotelName = appState?.hotelName || publicState?.hotelName || 'نظام إدارة الفنادق';
  const showDevCorner = view === 'login' || view === 'expired' || view === 'admin';
  const showMobileBottomNav = Boolean(currentUser && (view === 'dashboard' || view === 'admin'));

  return (
    <>
      <div id="app-shell-root" className="min-h-screen flex flex-col">
        {/* Floating Developer Corner Button (matching #devCornerBtn) */}
        {showDevCorner && (
          <button
            type="button"
            onClick={() => setShowDevModal(true)}
            className="dev-btn-corner"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>بوابة المطور</span>
          </button>
        )}

        {/* Top Banner (1:1 Index.html .banner) */}
        <header className="banner mb-4">
          <div className="max-w-7xl mx-auto px-4 flex justify-between items-center flex-wrap gap-2">
            <div>
              <h2 className="mb-0 text-xl sm:text-2xl font-extrabold">{activeHotelName}</h2>
              {currentUser && (
                <small className="text-sky-200 font-semibold text-xs">
                  {currentUser.role === 'ADMIN' ? 'Admin' : currentUser.name}
                </small>
              )}
            </div>

            <div className="flex items-center flex-wrap gap-2">
              {currentUser && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-grad-danger px-3 py-1.5 text-xs min-h-[38px]"
                  aria-label="خروج"
                >
                  <LogOut className="w-4 h-4" />
                  <span>خروج</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className={`flex-1 ${showMobileBottomNav ? 'pb-20 md:pb-6' : 'pb-6'}`}>
          {view === 'loading' && (
            <div className="max-w-md mx-auto mt-16 p-8 text-center">
              <div className="w-10 h-10 border-4 border-[var(--theme-accent-primary)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm font-bold text-[var(--theme-text-muted)]">
                جاري مزامنة بيانات الفندق...
              </p>
            </div>
          )}

          {/* Setup View (1:1 Index.html #setupView) */}
          {view === 'setup' && (
            <div className="max-w-xl mx-auto px-4 pt-4">
              <form onSubmit={handleSetupSubmit} className="card-custom p-6 space-y-3 text-sm">
                <h4 className="text-center font-extrabold text-xl text-[var(--theme-accent-primary)] mb-1">
                  إعداد الفندق
                </h4>
                <p className="text-[var(--theme-text-muted)] text-center text-xs mb-2">
                  بيانات الفندق الأساسية
                </p>

                <div
                  className={
                    !authHelpers.isFirebaseConfigured
                      ? 'rounded-xl border border-amber-400/80 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-950 dark:text-amber-100 space-y-3'
                      : 'hotel-subtle-box p-3.5 space-y-3'
                  }
                >
                  {!authHelpers.isFirebaseConfigured && (
                    <div className="pb-3 border-b border-amber-400/50 space-y-2 leading-relaxed">
                      <div className="font-extrabold text-amber-900 dark:text-amber-200">
                        مطلوب عند الإنشاء أول مرة
                      </div>
                      <div
                        dir="rtl"
                        className="rounded-lg bg-white/90 dark:bg-slate-900/90 border border-amber-300/80 dark:border-amber-700/60 p-2 font-bold text-[11px] select-all text-slate-800 dark:text-slate-100"
                      >
                        {FIREBASE_SETUP_PROMPT}
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleCopyFirebasePrompt}
                          className="btn-grad-secondary px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          {promptCopied ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{promptCopied ? 'تم النسخ' : 'نسخ الأمر'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-xs">
                      <div className="font-bold">حساب Google المالك:</div>
                      <div className="text-[var(--theme-text-muted)] font-mono-nums" dir="ltr">
                        {googleAuth.signedIn ? googleAuth.email : 'غير مربوط بعد'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleGoogleConnect(googleAuth.signedIn)}
                      className="btn-grad-secondary px-3 py-1.5 text-xs font-bold"
                    >
                      {googleAuth.signedIn ? 'تغيير الحساب' : 'ربط حساب Google'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    اسم الفندق <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={setupHotelName}
                    onChange={(e) => setSetupHotelName(e.target.value)}
                    placeholder="مثال: فندق الواحة"
                    className="hotel-input w-full px-3.5 py-2.5"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">عنوان الفندق</label>
                  <input
                    type="text"
                    value={setupHotelAddress}
                    onChange={(e) => setSetupHotelAddress(e.target.value)}
                    placeholder="المدينة - الشارع"
                    className="hotel-input w-full px-3.5 py-2.5"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-bold mb-1">هاتف 1</label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={setupHotelPhone1}
                      onChange={(e) => setSetupHotelPhone1(e.target.value)}
                      placeholder="0750XXXXXXX"
                      className="hotel-input w-full px-3 py-2 font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">هاتف 2</label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={setupHotelPhone2}
                      onChange={(e) => setSetupHotelPhone2(e.target.value)}
                      placeholder="0770XXXXXXX"
                      className="hotel-input w-full px-3 py-2 font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">هاتف 3</label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={setupHotelPhone3}
                      onChange={(e) => setSetupHotelPhone3(e.target.value)}
                      placeholder="0780XXXXXXX"
                      className="hotel-input w-full px-3 py-2 font-mono-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    الواتساب المعتمد (للاستخدام الداخلي فقط)
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={setupHotelPhone}
                    onChange={(e) => setSetupHotelPhone(e.target.value)}
                    placeholder="00964750XXXXXXX"
                    className="hotel-input w-full px-3.5 py-2.5 font-mono-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">البريد الإلكتروني</label>
                  <input
                    type="email"
                    dir="ltr"
                    value={setupHotelEmail}
                    onChange={(e) => setSetupHotelEmail(e.target.value)}
                    placeholder="info@hotel.com"
                    className="hotel-input w-full px-3.5 py-2.5 font-mono-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    رمز المدير <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="password"
                    value={setupAdminPass}
                    onChange={(e) => setSetupAdminPass(e.target.value)}
                    placeholder="••••••••"
                    className="hotel-input w-full px-3.5 py-2.5"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-grad-primary w-full py-2.5 text-sm min-h-[46px]"
                >
                  حفظ والبدء
                </button>
              </form>
            </div>
          )}

          {/* Public Home View */}
          {view === 'public' && publicState && (
            <PublicHomeView publicState={publicState} onGoToLogin={() => setView('login')} />
          )}

          {/* Login View (1:1 Index.html #loginView + Google Auth gate) */}
          {view === 'login' && (
            <div className="max-w-md mx-auto px-4 pt-6">
              {!googleAuth.signedIn ? (
                <div className="card-custom p-6 space-y-4 text-sm text-center">
                  <div className="flex justify-between items-center mb-1">
                    <h4 className="font-extrabold text-lg mb-0">دخول الإدارة والموظفين</h4>
                    <button
                      type="button"
                      onClick={() => setView('public')}
                      className="px-3 py-1.5 rounded-xl border border-[var(--theme-border-accent)] text-xs font-bold cursor-pointer"
                    >
                      الرئيسية
                    </button>
                  </div>
                  <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed">
                    لأمان بيانات النزلاء والفندق، سجّل الدخول أولاً بحساب Google المعتمد للمنشأة.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleGoogleConnect(false)}
                    className="btn-grad-primary w-full py-2.5 text-sm min-h-[46px]"
                  >
                    تسجيل الدخول بحساب Google
                  </button>
                </div>
              ) : !googleAuth.authorized ? (
                <div className="card-custom p-6 space-y-4 text-sm text-center">
                  <div className="flex justify-between items-center mb-1">
                    <h4 className="font-extrabold text-lg mb-0">حساب غير مخول</h4>
                    <button
                      type="button"
                      onClick={() => setView('public')}
                      className="px-3 py-1.5 rounded-xl border border-[var(--theme-border-accent)] text-xs font-bold cursor-pointer"
                    >
                      الرئيسية
                    </button>
                  </div>
                  <p className="text-xs text-rose-600 font-bold" dir="ltr">
                    {googleAuth.email}
                  </p>
                  <p className="text-xs text-[var(--theme-text-muted)]">
                    هذا الحساب غير مصرح له بإدارة هذا الفندق. اختر حساب المالك المعتمد.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleGoogleConnect(true)}
                    className="btn-grad-primary w-full py-2.5 text-sm min-h-[46px]"
                  >
                    تبديل حساب Google
                  </button>
                </div>
              ) : (
                <form onSubmit={handleLoginSubmit} className="card-custom p-6 space-y-4 text-sm">
                  <div className="flex justify-between items-center mb-1">
                    <h4 className="font-extrabold text-lg mb-0">تسجيل الدخول</h4>
                    <button
                      type="button"
                      onClick={() => setView('public')}
                      className="px-3 py-1.5 rounded-xl border border-[var(--theme-border-accent)] text-xs font-bold cursor-pointer"
                    >
                      الرئيسية
                    </button>
                  </div>

                  <div className="hotel-subtle-box px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-mono-nums text-[var(--theme-text-muted)]" dir="ltr">
                      {googleAuth.email}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleGoogleConnect(true)}
                      className="text-[var(--theme-accent-primary)] font-bold shrink-0 cursor-pointer"
                    >
                      تبديل
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">الحساب / الموظف</label>
                    <select
                      value={loginUser}
                      onChange={(e) => setLoginUser(e.target.value)}
                      className="hotel-select w-full px-3.5 py-2.5"
                    >
                      <option value="__ADMIN__">Admin</option>
                      {(publicState?.employees || []).map((emp) => (
                        <option key={emp.name} value={emp.name}>
                          {emp.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">الرمز السري</label>
                    <input
                      type="password"
                      autoFocus
                      value={loginPass}
                      onChange={(e) => setLoginPass(e.target.value)}
                      placeholder="••••••"
                      className="hotel-input w-full px-3.5 py-2.5"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-grad-primary w-full py-2.5 text-sm min-h-[46px]"
                  >
                    دخول للنظام
                  </button>
                </form>
              )}
            </div>
          )}

          {/* License Expired View */}
          {view === 'expired' && (
            <div className="max-w-lg mx-auto px-4 pt-10">
              <div className="card-custom p-8 text-center space-y-3">
                <ShieldAlert className="w-11 h-11 text-rose-600 mx-auto" />
                <h3 className="text-rose-600 font-extrabold text-xl">انتهت صلاحية الترخيص</h3>
                <p className="text-sm text-[var(--theme-text-muted)]">{expiredMessage}</p>
                <button
                  type="button"
                  onClick={() => setShowDevModal(true)}
                  className="btn-grad-secondary px-6 py-2.5 text-sm mt-2"
                >
                  تفعيل الترخيص
                </button>
              </div>
            </div>
          )}

          {/* Staff & Admin Room Dashboard (1:1 Index.html #dashboardView) */}
          {view === 'dashboard' && appState && currentUser && (
            <div className="max-w-7xl mx-auto px-3 sm:px-5 space-y-4">
              {/* Control Panel */}
              <div className="rooms-control-panel">
                <div className="rooms-panel-top">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-extrabold text-xl mb-0">لوحة حالة الغرف</h4>
                    {searchQuery.trim() && (
                      <span className="search-free-badge">
                        <Search className="w-3.5 h-3.5" />
                        <span>بحث شامل</span>
                      </span>
                    )}
                  </div>
                  <div className="flex justify-between items-center gap-2 flex-wrap">
                    <ThemeSwitcherButton theme={theme} onChange={setTheme} />
                    <div className="flex items-center gap-2 flex-wrap">
                      {currentUser.role === 'ADMIN' && (
                        <button
                          type="button"
                          onClick={() => setView('admin')}
                          className="modern-ctrl-btn btn-modern-admin-back px-4 min-h-[46px] text-sm"
                        >
                          <Settings className="w-4 h-4" />
                          <span>لوحة الإدارة</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3 Category Boxes matching Index.html */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {/* Category 1: حالات الغرف */}
                  <div className="category-box">
                    <div className="category-title">
                      <span>حالات الغرف</span>
                      <LayoutGrid className="w-4 h-4 text-[var(--theme-text-muted)]" />
                    </div>
                    <div className="status-grid-2x2">
                      <button
                        type="button"
                        onClick={() => setStatusFilter('ALL')}
                        className={`btn-grad-primary filter-pill-btn ${
                          statusFilter === 'ALL' ? 'active-filter' : ''
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>الكل ({stats.total})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter('AVAILABLE')}
                        className={`btn-grad-success filter-pill-btn ${
                          statusFilter === 'AVAILABLE' ? 'active-filter' : ''
                        }`}
                      >
                        <DoorOpen className="w-3.5 h-3.5" />
                        <span>متاحة ({stats.available})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter('OCCUPIED')}
                        className={`btn-grad-danger filter-pill-btn ${
                          statusFilter === 'OCCUPIED' ? 'active-filter' : ''
                        }`}
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>مشغولة ({stats.occupied})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter('RESERVED')}
                        className={`btn-grad-warning filter-pill-btn ${
                          statusFilter === 'RESERVED' ? 'active-filter' : ''
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>محجوزة ({stats.reserved})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter('CLEANING')}
                        className={`btn-cleaning-pill filter-pill-btn ${
                          statusFilter === 'CLEANING' ? 'active-filter' : ''
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>تنظيف ({stats.cleaning})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter('MAINTENANCE')}
                        className={`btn-maintenance-pill filter-pill-btn ${
                          statusFilter === 'MAINTENANCE' ? 'active-filter' : ''
                        }`}
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>صيانة ({stats.maintenance})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter('DUE_CHECKOUT')}
                        className={`span-full-col btn-due-checkout-pill filter-pill-btn ${
                          stats.overdueCount > 0 ? 'has-due' : ''
                        } ${statusFilter === 'DUE_CHECKOUT' ? 'active-filter' : ''}`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          {stats.dueCheckout > 0
                            ? `مغادرة اليوم: ${stats.dueTodayCount} | متأخرة: ${stats.overdueCount}`
                            : 'مغادرة اليوم / متأخرة (0)'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Category 2: التنقلات والإخلاء */}
                  <div className="category-box">
                    <div className="category-title">
                      <span>التنقلات والإخلاء</span>
                      <ArrowLeftRight className="w-4 h-4 text-[var(--theme-text-muted)]" />
                    </div>
                    <div className="actions-grid-2x2">
                      <button
                        type="button"
                        onClick={() => setShowTransferGuest(true)}
                        className="modern-ctrl-btn btn-modern-transfer-guest py-2.5 px-2 text-xs min-h-[44px]"
                      >
                        <ArrowLeftRight className="w-4 h-4" />
                        <span>نقل نزيل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowTransferRes(true)}
                        className="modern-ctrl-btn btn-modern-transfer-res py-2.5 px-2 text-xs min-h-[44px]"
                      >
                        <Bookmark className="w-4 h-4" />
                        <span>نقل حجز</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowGroupCheckout(true)}
                        className="span-full-col modern-ctrl-btn btn-modern-group-checkout py-2.5 px-3 text-xs min-h-[44px]"
                      >
                        <UserMinus className="w-4 h-4" />
                        <span>إخلاء كروب</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowArchivedGroups(true)}
                        className="span-full-col modern-ctrl-btn btn-grad-teal py-2.5 px-3 text-xs min-h-[44px]"
                      >
                        <Archive className="w-4 h-4" />
                        <span>أرشيف الكروبات</span>
                      </button>
                    </div>
                  </div>

                  {/* Category 3: التقارير والإدارة */}
                  <div className="category-box md:col-span-2 lg:col-span-1">
                    <div className="category-title">
                      <span>التقارير والإدارة</span>
                      <MapIcon className="w-4 h-4 text-[var(--theme-text-muted)]" />
                    </div>
                    <div className="reports-admin-merged-grid">
                      <button
                        type="button"
                        onClick={() => setShowHotelMap(true)}
                        className="modern-ctrl-btn btn-modern-report-map py-2.5 px-3 text-xs min-h-[46px]"
                      >
                        <MapIcon className="w-4 h-4" />
                        <span>حالة الفندق</span>
                      </button>
                      {companyFilter !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => setShowGroupReport(true)}
                          className="modern-ctrl-btn btn-modern-report-group py-2.5 px-3 text-xs min-h-[46px]"
                        >
                          <Briefcase className="w-4 h-4" />
                          <span>تقرير الكروب</span>
                        </button>
                      )}
                      {undoItem && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleUndoLast}
                          title={undoItem.label}
                          className="modern-ctrl-btn btn-modern-undo py-2.5 px-3 text-xs min-h-[46px]"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>تراجع عن آخر عملية</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Search Bar matching Index.html */}
              <div className="quick-search-bar">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                  <div className="md:col-span-5 relative">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        if (e.target.value.trim()) setStatusFilter('ALL');
                      }}
                      placeholder="بحث بالاسم أو الجوال أو الغرفة..."
                      className="hotel-input w-full pr-3.5 pl-9 py-2.5 text-sm"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="مسح البحث"
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-extrabold flex items-center justify-center cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="md:col-span-4">
                    <select
                      value={companyFilter}
                      onChange={(e) => setCompanyFilter(e.target.value)}
                      className="hotel-select w-full px-3 py-2.5 text-xs font-bold"
                    >
                      <option value="ALL">كل الشركات / الكروبات</option>
                      {companiesList.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <select
                      value={roomTypeFilter}
                      onChange={(e) => setRoomTypeFilter(e.target.value)}
                      className="hotel-select w-full px-3 py-2.5 text-xs font-bold"
                    >
                      <option value="ALL">كل أنواع الغرف</option>
                      {ROOM_TYPES_LIST.map((t) => (
                        <option key={t} value={t}>
                          {t} (المتاحة)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Rooms Grid */}
              {filteredRooms.length === 0 ? (
                <div className="card-custom p-12 text-center space-y-2">
                  <BedDouble className="w-10 h-10 text-[var(--theme-text-muted)] mx-auto" />
                  <p className="text-sm font-bold">
                    {rooms.length === 0
                      ? 'لا توجد غرف مضافة بعد — افتح لوحة الإدارة لإضافة الغرف.'
                      : 'لا توجد غرف تطابق شروط البحث الحالية.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                  {filteredRooms.map((rm) => {
                    const st = String(rm.status || 'متاحة').trim();
                    const isOcc = st === 'مشغولة';
                    const isClean = st === 'تحت التنظيف';
                    const isMaint = st === 'تحت الصيانة';
                    const isRes = rm.hasBooking;
                    const dueSt = getRoomDueStatus(rm, todayIso);
                    const pricing = computeStoredRoomPricing(rm);

                    const cardVariant = isMaint
                      ? 'maintenance'
                      : isClean
                        ? 'cleaning'
                        : isOcc
                          ? `occupied ${
                              dueSt === 'overdue'
                                ? 'due-overdue'
                                : dueSt === 'today'
                                  ? 'due-today'
                                  : ''
                            }`
                          : isRes
                            ? 'reserved'
                            : '';

                    const badgeCls = isMaint
                      ? 'bg-slate-600 text-white'
                      : isClean
                        ? 'bg-sky-600 text-white'
                        : isOcc
                          ? 'bg-rose-600 text-white'
                          : isRes
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-emerald-600 text-white';

                    const statusLabel = isMaint
                      ? 'تحت الصيانة'
                      : isClean
                        ? 'تحت التنظيف'
                        : isOcc
                          ? 'مشغولة'
                          : isRes
                            ? 'محجوزة'
                            : 'متاحة';

                    return (
                      <button
                        key={rm.id}
                        type="button"
                        onClick={() => setSelectedRoom(rm)}
                        className={`room-card ${cardVariant} p-4 text-right flex flex-col justify-between gap-2`}
                      >
                        <div className="w-full">
                          <div className="flex justify-between items-center gap-2 mb-1.5">
                            <h5 className="text-lg font-extrabold mb-0 tabular-nums">
                              غرفة {rm.number}
                            </h5>
                            <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold ${badgeCls}`}>
                              {statusLabel}
                            </span>
                          </div>

                          <div className="text-xs font-semibold text-[var(--theme-text-muted)] mb-2">
                            {rm.type} • {rm.beds} أسرة
                          </div>

                          {isOcc && (
                            <div className="space-y-1 text-xs border-t border-black/10 dark:border-white/10 pt-2">
                              <div className="font-extrabold truncate">
                                النزيل: {rm.guestName || 'نزيل مقيم'}
                              </div>
                              {rm.companyName && (
                                <div className="group-badge-pill">
                                  <Briefcase className="w-3.5 h-3.5" />
                                  <span>{rm.companyName}</span>
                                </div>
                              )}
                              <div className="text-[var(--theme-text-muted)] tabular-nums">
                                {rm.fromDate || '-'} ← {rm.toDate || '-'} ({rm.nights || 0} ليلة)
                              </div>
                              {dueSt && (
                                <div
                                  className={`due-checkout-pill ${
                                    dueSt === 'overdue' ? 'is-overdue' : 'is-today'
                                  }`}
                                >
                                  <Clock className="w-3 h-3" />
                                  <span>
                                    {dueSt === 'overdue' ? 'متأخر عن المغادرة' : 'مغادرة اليوم'}
                                  </span>
                                </div>
                              )}
                              {!rm.companyName && pricing.remainingAmount > 0 && (
                                <div className="font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                                  المتبقي: {pricing.remainingAmount.toLocaleString()} د.ع
                                </div>
                              )}
                            </div>
                          )}

                          {!isOcc && !isMaint && !isClean && !isRes && (
                            <div className="text-[11px] text-[var(--theme-text-muted)] font-semibold pt-1">
                              إدارة التسكين والحجز
                            </div>
                          )}

                          {isClean && (
                            <div className="text-xs text-sky-700 dark:text-sky-300 font-bold flex items-center gap-1.5 pt-1">
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>بانتظار تأكيد إتمام التنظيف</span>
                            </div>
                          )}

                          {isMaint && (
                            <div className="text-xs text-slate-600 dark:text-slate-300 font-bold flex items-center gap-1.5 pt-1">
                              <Wrench className="w-3.5 h-3.5" />
                              <span>تحت الصيانة — التسكين معطل</span>
                            </div>
                          )}

                          {isRes && (
                            <div className="booking-alert-pill">
                              <Bookmark className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                حجز: {rm.bookingCustomer || '-'} ({rm.bookingFrom || '-'})
                              </span>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Admin Console View */}
          {view === 'admin' && appState && currentUser?.role === 'ADMIN' && (
            <AdminConsole
              appState={appState}
              theme={theme}
              onThemeChange={setTheme}
              onStateUpdated={handleStateUpdated}
              onGoToDashboard={() => setView('dashboard')}
              onPrint={handleTriggerPrint}
              showAlert={showAlert}
            />
          )}
        </main>

        {/* System Footer (C2 Icon 30px + 009647701608277) */}
        <SystemFooter brand={brand} />

        {/* Mobile Bottom Navigation Bar */}
        {showMobileBottomNav && (
          <nav
            className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--app-surface)] border-t border-[var(--theme-border-soft)] pb-safe shadow-lg"
            aria-label="التنقل الرئيسي"
          >
            <div className="h-14 flex items-center justify-around px-2 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setView('dashboard')}
                className={`flex flex-col items-center justify-center gap-0.5 min-w-[64px] py-1 cursor-pointer ${
                  view === 'dashboard'
                    ? 'text-[var(--theme-accent-primary)]'
                    : 'text-[var(--theme-text-muted)]'
                }`}
              >
                <LayoutGrid className="w-5 h-5" />
                <span>الغرف</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('dashboard');
                  setShowHotelMap(true);
                }}
                className="flex flex-col items-center justify-center gap-0.5 min-w-[64px] py-1 text-[var(--theme-text-muted)] cursor-pointer"
              >
                <MapIcon className="w-5 h-5" />
                <span>الخارطة</span>
              </button>
              {currentUser?.role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={() => setView('admin')}
                  className={`flex flex-col items-center justify-center gap-0.5 min-w-[64px] py-1 cursor-pointer ${
                    view === 'admin'
                      ? 'text-[var(--theme-accent-primary)]'
                      : 'text-[var(--theme-text-muted)]'
                  }`}
                >
                  <Settings className="w-5 h-5" />
                  <span>الإدارة</span>
                </button>
              )}
            </div>
          </nav>
        )}

      {/* Room Detail Modal */}
      {selectedRoom && appState && (
        <RoomDetailModal
          room={selectedRoom}
          allRooms={appState.rooms}
          knownGuests={appState.knownGuests || []}
          employees={appState.employees}
          currentUser={currentUser}
          brand={brand}
          onClose={() => setSelectedRoom(null)}
          onStateUpdated={handleStateUpdated}
          onCaptureUndo={(snapshotRoom, label) =>
            setUndoItem({
              payload: {
                type: 'room_snapshot',
                roomSnapshot: {
                  rowIndex: snapshotRoom.rowIndex,
                  room: JSON.parse(JSON.stringify(snapshotRoom)),
                },
              },
              label,
            })
          }
          onPrint={handleTriggerPrint}
          showAlert={showAlert}
        />
      )}

      {/* Dashboard Operational Modals */}
      {appState && currentUser && (
        <>
          <TransferGuestModal
            open={showTransferGuest}
            rooms={appState.rooms}
            onClose={() => setShowTransferGuest(false)}
            onCaptureUndo={(payload, label) => setUndoItem({ payload, label })}
            onStateUpdated={handleStateUpdated}
            showAlert={showAlert}
          />
          <TransferReservationModal
            open={showTransferRes}
            rooms={appState.rooms}
            onClose={() => setShowTransferRes(false)}
            onCaptureUndo={(payload, label) => setUndoItem({ payload, label })}
            onStateUpdated={handleStateUpdated}
            showAlert={showAlert}
          />
          <GroupCheckoutModal
            open={showGroupCheckout}
            rooms={appState.rooms}
            actorName={currentUser.name}
            onClose={() => setShowGroupCheckout(false)}
            onCaptureUndo={(payload, label) => setUndoItem({ payload, label })}
            onStateUpdated={handleStateUpdated}
            showAlert={showAlert}
          />
          <HotelMapModal
            open={showHotelMap}
            rooms={appState.rooms}
            brand={brand}
            onClose={() => setShowHotelMap(false)}
            onPrint={handleTriggerPrint}
          />
          <CompanyGroupReportModal
            open={showGroupReport}
            groupName={companyFilter}
            rooms={appState.rooms}
            brand={brand}
            onClose={() => setShowGroupReport(false)}
            onPrint={handleTriggerPrint}
          />
          <ArchivedGroupsModal
            open={showArchivedGroups}
            brand={brand}
            onClose={() => setShowArchivedGroups(false)}
            onPrint={handleTriggerPrint}
            showAlert={showAlert}
          />
        </>
      )}

      {/* Developer License & Android Modal */}
      <DeveloperModal
        open={showDevModal}
        hotelName={appState?.hotelName || publicState?.hotelName}
        onClose={() => setShowDevModal(false)}
        onLicenseUpdated={loadBootstrap}
        onStateUpdated={handleStateUpdated}
        showAlert={showAlert}
      />

      {/* Offline Toast & Global Alert */}
      <OfflineIndicator />
      <AlertModal
        alert={alert}
        onDismiss={() => {
          const cb = alert.onClose;
          setAlert((prev) => ({ ...prev, open: false, onClose: undefined }));
          if (cb) cb();
        }}
      />
      </div>

      {/* A4 Direct Print Sheet */}
      <PrintSheet payload={printPayload} />
    </>
  );
}
