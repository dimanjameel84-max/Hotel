/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BedDouble,
  Bell,
  BellRing,
  Bookmark,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Clock,
  DoorOpen,
  Layers,
  LayoutGrid,
  LogOut,
  Map as MapIcon,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserMinus,
  Wrench,
} from 'lucide-react';
import { OfflineSyncBlockingOverlay } from './components/OfflineSyncWidget';
import { PrintSheet, type PrintPayload } from './components/PrintSheet';
import { PublicHomeView } from './components/PublicHomeView';

const AdminConsole = lazy(() =>
  import('./components/AdminConsole').then((m) => ({ default: m.AdminConsole }))
);
const DailyExpenseModal = lazy(() =>
  import('./components/DailyExpenseModal').then((m) => ({ default: m.DailyExpenseModal }))
);
const ArchivedGroupsModal = lazy(() =>
  import('./components/DashboardModals').then((m) => ({ default: m.ArchivedGroupsModal }))
);
const CompanyGroupReportModal = lazy(() =>
  import('./components/DashboardModals').then((m) => ({ default: m.CompanyGroupReportModal }))
);
const GroupCheckoutModal = lazy(() =>
  import('./components/DashboardModals').then((m) => ({ default: m.GroupCheckoutModal }))
);
const HotelMapModal = lazy(() =>
  import('./components/DashboardModals').then((m) => ({ default: m.HotelMapModal }))
);
const TransferGuestModal = lazy(() =>
  import('./components/DashboardModals').then((m) => ({ default: m.TransferGuestModal }))
);
const TransferReservationModal = lazy(() =>
  import('./components/DashboardModals').then((m) => ({ default: m.TransferReservationModal }))
);
const DeveloperModal = lazy(() =>
  import('./components/DeveloperModal').then((m) => ({ default: m.DeveloperModal }))
);
const HotelSetupShowcase = lazy(() =>
  import('./components/HotelSetupShowcase').then((m) => ({ default: m.HotelSetupShowcase }))
);
const RoomDetailModal = lazy(() =>
  import('./components/RoomDetailModal').then((m) => ({ default: m.RoomDetailModal }))
);
const ServiceRequestsModal = lazy(() =>
  import('./components/ServiceRequestsModal').then((m) => ({ default: m.ServiceRequestsModal }))
);
import {
  AlertModal,
  type AlertState,
  AppUpdateNotification,
  HotelIconImg,
  LanguageSwitcherButton,
  OfflineIndicator,
  SystemFooter,
  ThemeSwitcherButton,
} from './components/ShellComponents';
import {
  api,
  authHelpers,
  clearAuthToken,
  setAuthToken,
  setOnSessionExpired,
  setOnSyncStateRefresh,
} from './lib/api';
import { subscribeStaffServiceRequests, syncServiceRoomNumbers } from './lib/guestServices';
import { getSavedLanguage, translateBackendMessage, TRANSLATIONS, useI18n } from './lib/i18n';
import { triggerSync } from './lib/offlineSyncEngine';
import {
  compareFloors,
  computeStoredRoomPricing,
  extractFriendlyErrorMessage,
  formatFloorLabel,
  formatWhatsappPhone,
  generateQrPngDataUrl,
  getEffectiveLogoSrc,
  getLocalTodayIso,
  getRoomDueStatus,
  normalizeFloorValue,
  PROGRAM_ICON_URL,
  PROGRAM_SUPPORT_PHONE_DISPLAY,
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

type AppView = 'loading' | 'welcome' | 'setup' | 'public' | 'login' | 'expired' | 'dashboard' | 'admin';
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

export default function App() {
  const { t, tf, trStatus, trType, trError, isRtl } = useI18n();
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
  const [busy, setBusy] = useState(false);
  const [refreshingData, setRefreshingData] = useState(false);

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
  const [groupByFloor, setGroupByFloor] = useState(false);
  const [expandedFloorKey, setExpandedFloorKey] = useState<string | null>(null);
  const [collapsedFilterFloors, setCollapsedFilterFloors] = useState<Record<string, boolean>>({});
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return true;
    }
    try {
      return localStorage.getItem('rtm_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [openSidebarGroup, setOpenSidebarGroup] = useState<
    'status' | 'prep' | 'moves' | 'groups' | 'followup' | 'admin' | null
  >(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [setupShowcaseSeen, setSetupShowcaseSeen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rtm_setup_showcase_seen_v1') === '1';
    } catch {
      return false;
    }
  });
  const handleCompleteSetupShowcase = useCallback(() => {
    try {
      localStorage.setItem('rtm_setup_showcase_seen_v1', '1');
    } catch {
      // ignore storage restrictions
    }
    setSetupShowcaseSeen(true);
  }, []);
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
  const [showDailyExpense, setShowDailyExpense] = useState(false);

  // Guest Service Requests & Live Notifications
  const [serviceRequests, setServiceRequests] = useState<
    import('./types').ServiceRequestRecord[]
  >([]);
  const [showServiceRequestsModal, setShowServiceRequestsModal] = useState(false);
  const [serviceRoomFilter, setServiceRoomFilter] = useState('');
  const [liveServiceToast, setLiveServiceToast] = useState<{
    roomNumber: string;
    title: string;
    urgent: boolean;
  } | null>(null);
  const seenServiceIdsRef = useRef<Set<string>>(new Set());
  const serviceInitDoneRef = useRef(false);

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

  const didBootstrapRef = useRef(false);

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
        const curLang = getSavedLanguage();
        const curT = TRANSLATIONS[curLang];
        setExpiredMessage(
          pub.message ? translateBackendMessage(pub.message, curLang) : curT.expiredDefaultMsg
        );
        setView('expired');
      } else if (pub.needsAuth) {
        setView('welcome');
      } else if (!pub.isSetup) {
        setView('setup');
      } else {
        setView('public');
      }
    } catch {
      setView('welcome');
    }
  }, []);

  useEffect(() => {
    setOnSessionExpired(() => {
      const curT = TRANSLATIONS[getSavedLanguage()];
      setCurrentUser(null);
      setAppState(null);
      setSelectedRoom(null);
      setShowTransferGuest(false);
      setShowTransferRes(false);
      setShowGroupCheckout(false);
      setShowHotelMap(false);
      setShowGroupReport(false);
      setShowArchivedGroups(false);
      setShowDailyExpense(false);
      loadBootstrap();
      showAlert(curT.sessionExpiredTitle, curT.sessionExpiredMsg, 'warn');
    });
    setOnSyncStateRefresh((freshState) => {
      setAppState(freshState);
      setSelectedRoom((prevRoom) =>
        prevRoom
          ? freshState.rooms.find(
              (r) => r.rowIndex === prevRoom.rowIndex || r.number === prevRoom.number
            ) || prevRoom
          : null
      );
    });
    if (!didBootstrapRef.current) {
      didBootstrapRef.current = true;
      loadBootstrap();
      try {
        const sp = new URLSearchParams(window.location.search);
        if (sp.get('dev') === '1' || window.location.hash === '#dev') {
          setShowDevModal(true);
        }
      } catch {
        // ignore URL parse error
      }
    }
  }, [loadBootstrap, showAlert]);

  // Keep the browser URL synced with the active hotel's unique ?hotel= link
  useEffect(() => {
    const activeId = appState?.hotelId || publicState?.hotelId || '';
    if (
      !activeId ||
      (view !== 'public' &&
        view !== 'login' &&
        view !== 'dashboard' &&
        view !== 'admin' &&
        view !== 'expired')
    ) {
      return;
    }
    try {
      const currentUrl = new URL(window.location.href);
      if (currentUrl.searchParams.get('hotel') !== activeId) {
        currentUrl.pathname = '/';
        currentUrl.searchParams.set('hotel', activeId);
        window.history.replaceState(null, '', `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
      }
    } catch {
      // ignore history errors
    }
  }, [appState?.hotelId, publicState?.hotelId, view]);

  const printTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const printFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleTriggerPrint = useCallback((payload: PrintPayload) => {
    const modeClass =
      payload.kind === 'hotel_map'
        ? 'printing-hotel-status-a4'
        : payload.kind === 'checkout_report' ||
            payload.kind === 'group_report' ||
            payload.kind === 'employee_profits_report' ||
            payload.kind === 'vouchers_archive_report' ||
            payload.kind === 'expenses_report' ||
            payload.kind === 'hr_report' ||
            payload.kind === 'net_profit_report'
          ? 'printing-revenue-table'
          : '';
    if (printTimerRef.current) clearTimeout(printTimerRef.current);
    if (printFallbackRef.current) clearTimeout(printFallbackRef.current);
    document.body.classList.remove('printing-hotel-status-a4', 'printing-revenue-table');
    if (modeClass) document.body.classList.add(modeClass);
    setPrintPayload(payload);
    const cleanup = () => {
      if (printFallbackRef.current) {
        clearTimeout(printFallbackRef.current);
        printFallbackRef.current = null;
      }
      document.body.classList.remove('printing-hotel-status-a4', 'printing-revenue-table');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    printTimerRef.current = setTimeout(() => {
      printTimerRef.current = null;
      window.print();
      printFallbackRef.current = setTimeout(cleanup, 1200);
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
      return showAlert(t.notice, t.setupMissingWarn, 'warn');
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
      let finalState = res.data;
      const hotelUrl =
        finalState.appWebUrl ||
        (finalState.hotelId
          ? `${window.location.origin}/?hotel=${encodeURIComponent(finalState.hotelId)}`
          : '');
      if (hotelUrl && !finalState.hotelBarcode) {
        try {
          const qr = generateQrPngDataUrl(hotelUrl, 360, { icon: 'link' });
          if (qr) {
            finalState = await api.updateHotelSettings({ hotelBarcode: qr, removeBarcode: false });
          }
        } catch {
          // non-fatal if barcode generation fails
        }
      }
      setAppState(finalState);
      await refreshGoogleAuth();
      SoundFX.playOperation();
      setView('admin');
      showAlert(t.setupSuccessTitle, t.setupSuccessMsg, 'success');
    } catch (err) {
      showAlert(t.error, extractFriendlyErrorMessage(err, t.setupFailFallback), 'error');
    } finally {
      setBusy(false);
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
      if (view !== 'login') {
        await loadBootstrap();
      }
      SoundFX.playOperation();
    } catch (err) {
      showAlert(
        t.googleSignInErrorTitle,
        extractFriendlyErrorMessage(err, t.googleSignInErrorMsg),
        'warn'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginPass.trim()) return showAlert(t.notice, t.loginEnterPassWarn, 'warn');
    setBusy(true);
    try {
      const res = await api.login(loginUser, loginPass);
      if (res.expired) {
        setExpiredMessage(res.message ? trError(res.message) : t.expiredDefaultMsg);
        setView('expired');
        return;
      }
      if (res.success && res.token && res.role && res.name) {
        setAuthToken(res.token);
        setCurrentUser({ role: res.role, name: res.name });
        setLoginPass('');
        const state = await api.getState();
        if (state.isExpired) {
          setExpiredMessage(state.message ? trError(state.message) : t.expiredDefaultMsg);
          setView('expired');
          return;
        }
        setAppState(state);
        SoundFX.playOperation();
        setView(res.role === 'ADMIN' ? 'admin' : 'dashboard');
      }
    } catch (err) {
      showAlert(
        t.loginErrorTitle,
        extractFriendlyErrorMessage(err, t.loginErrorFallback),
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

  const handleRefreshData = async () => {
    if (refreshingData || !currentUser) return;
    setRefreshingData(true);
    try {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        await triggerSync('manual-header').catch(() => undefined);
      }
      const freshState = await api.getState();
      if (freshState.isExpired) {
        setExpiredMessage(freshState.message ? trError(freshState.message) : t.expiredDefaultMsg);
        setView('expired');
        return;
      }
      setAppState(freshState);
      setSelectedRoom((prevRoom) =>
        prevRoom
          ? freshState.rooms.find(
              (r) => r.rowIndex === prevRoom.rowIndex || r.number === prevRoom.number
            ) || prevRoom
          : null
      );
      SoundFX.playOperation();
    } catch (err) {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        showAlert(t.error, extractFriendlyErrorMessage(err, t.syncFailed), 'error');
      }
    } finally {
      setRefreshingData(false);
    }
  };

  const handleUndoLast = async () => {
    if (!undoItem) return;
    setBusy(true);
    try {
      const next = await api.restoreUndoSnapshot(undoItem.payload);
      SoundFX.playOperation();
      handleStateUpdated(next);
      setUndoItem(null);
      showAlert(t.dashUndoDoneTitle, t.dashUndoDoneMsg, 'success');
    } catch (err) {
      showAlert(t.error, extractFriendlyErrorMessage(err, t.dashUndoFailMsg), 'error');
    } finally {
      setBusy(false);
    }
  };

  const brand: HotelBrandInfo = useMemo(
    () => ({
      hotelName: appState?.hotelName || publicState?.hotelName || t.defaultHotelName,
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
      appWebUrl: appState?.appWebUrl || publicState?.appWebUrl,
    }),
    [appState, publicState, t.defaultHotelName]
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

  const floorLabels = useMemo(
    () => ({
      ground: t.adminFloorGround,
      mezzanine: t.adminFloorMezzanine,
      floorPrefix: t.adminFloorPrefix,
      unassigned: t.adminFloorUnassigned,
    }),
    [t.adminFloorGround, t.adminFloorMezzanine, t.adminFloorPrefix, t.adminFloorUnassigned]
  );

  const hasAnyFloorAssigned = useMemo(
    () => rooms.some((r) => Boolean(normalizeFloorValue(r.floor))),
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
        const floorText = r.floor ? `${r.floor} ${formatFloorLabel(r.floor, floorLabels)}` : '';
        const hay =
          `${r.number} ${floorText} ${r.type} ${r.guestName} ${r.companyName} ${r.phone} ${r.bookingCustomer} ${r.bookingPhone} ${st}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    rooms,
    searchQuery,
    statusFilter,
    companyFilter,
    roomTypeFilter,
    floorLabels,
    todayIso,
  ]);

  const groupedFilteredRooms = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        label: string;
        rooms: RoomData[];
        available: number;
        occupied: number;
        cleaning: number;
        maintenance: number;
      }
    >();
    for (const rm of filteredRooms) {
      const f = normalizeFloorValue(rm.floor);
      const key = f || '__UNASSIGNED__';
      let g = groups.get(key);
      if (!g) {
        g = {
          key,
          label: f ? formatFloorLabel(f, floorLabels) : floorLabels.unassigned,
          rooms: [],
          available: 0,
          occupied: 0,
          cleaning: 0,
          maintenance: 0,
        };
        groups.set(key, g);
      }
      g.rooms.push(rm);
      const st = String(rm.status || 'متاحة').trim();
      if (st === 'مشغولة') g.occupied++;
      else if (st === 'تحت التنظيف') g.cleaning++;
      else if (st === 'تحت الصيانة') g.maintenance++;
      else g.available++;
    }
    return Array.from(groups.values()).sort((a, b) =>
      compareFloors(a.key === '__UNASSIGNED__' ? '' : a.key, b.key === '__UNASSIGNED__' ? '' : b.key)
    );
  }, [filteredRooms, floorLabels]);

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    companyFilter !== 'ALL' ||
    roomTypeFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  const handleResetAllFilters = useCallback(() => {
    setStatusFilter('ALL');
    setSearchQuery('');
    setCompanyFilter('ALL');
    setRoomTypeFilter('ALL');
    setCollapsedFilterFloors({});
    setMobileFiltersOpen(false);
  }, []);

  const handleSelectStatusFilter = useCallback((nextStatus: StatusFilter) => {
    setStatusFilter(nextStatus);
    setSearchQuery('');
    setCompanyFilter('ALL');
    setRoomTypeFilter('ALL');
    setCollapsedFilterFloors({});
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarCollapsed(true);
    }
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined' && window.innerWidth >= 768) {
        try {
          localStorage.setItem('rtm_sidebar_collapsed', next ? '1' : '0');
        } catch {
          // ignore storage restrictions
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (sidebarCollapsed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth < 768) {
        setSidebarCollapsed(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarCollapsed]);

  const handleSearchQueryChange = useCallback((nextQuery: string) => {
    setSearchQuery(nextQuery);
    setStatusFilter('ALL');
    setCompanyFilter('ALL');
    setRoomTypeFilter('ALL');
    setCollapsedFilterFloors({});
  }, []);

  const handleSelectCompanyFilter = useCallback((nextCompany: string) => {
    setCompanyFilter(nextCompany);
    setSearchQuery('');
    setStatusFilter('ALL');
    setRoomTypeFilter('ALL');
    setCollapsedFilterFloors({});
  }, []);

  const handleSelectRoomTypeFilter = useCallback((nextRoomType: string) => {
    setRoomTypeFilter(nextRoomType);
    setSearchQuery('');
    setStatusFilter('ALL');
    setCompanyFilter('ALL');
    setCollapsedFilterFloors({});
  }, []);

  const activeHotelName = appState?.hotelName || publicState?.hotelName || t.defaultHotelName;
  const activeHotelId = appState?.hotelId || publicState?.hotelId || '';
  const showMobileBottomNav = Boolean(currentUser && (view === 'dashboard' || view === 'admin'));

  // Keep config/public.serviceRoomNumbers synced with ALL rooms (including occupied)
  const allRoomNumbersKey = useMemo(
    () =>
      Array.from(
        new Set(
          (appState?.rooms || [])
            .map((r) => String(r.number || '').trim().toUpperCase())
            .filter(Boolean)
        )
      )
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
        .join('|'),
    [appState?.rooms]
  );

  useEffect(() => {
    if (!currentUser || !activeHotelId || !allRoomNumbersKey) return;
    void syncServiceRoomNumbers(activeHotelId, allRoomNumbersKey.split('|'));
  }, [currentUser, activeHotelId, allRoomNumbersKey]);

  // Subscribe to live guest service requests when staff is logged in
  useEffect(() => {
    if (!currentUser || !activeHotelId || (view !== 'dashboard' && view !== 'admin')) {
      setServiceRequests([]);
      serviceInitDoneRef.current = false;
      seenServiceIdsRef.current = new Set();
      return;
    }
    serviceInitDoneRef.current = false;
    seenServiceIdsRef.current = new Set();

    const unsub = subscribeStaffServiceRequests(activeHotelId, (items) => {
      setServiceRequests(items);
      if (!serviceInitDoneRef.current) {
        serviceInitDoneRef.current = true;
        items.forEach((it) => seenServiceIdsRef.current.add(it.id));
        return;
      }
      const freshGuestReq = items.find(
        (it) =>
          it.sender === 'guest' &&
          it.status === 'pending' &&
          !seenServiceIdsRef.current.has(it.id)
      );
      items.forEach((it) => seenServiceIdsRef.current.add(it.id));
      if (freshGuestReq) {
        SoundFX.playMessage();
        setLiveServiceToast({
          roomNumber: freshGuestReq.roomNumber,
          title: freshGuestReq.title,
          urgent: freshGuestReq.priority === 'urgent',
        });
        window.setTimeout(() => setLiveServiceToast(null), 8000);
        if (
          typeof window !== 'undefined' &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(
              tf('gsNewReqToastTitle', { room: freshGuestReq.roomNumber }),
              {
                body: freshGuestReq.details || freshGuestReq.title,
                icon: '/pwa-192x192.png',
                tag: `rtm-service-${freshGuestReq.id}`,
              }
            );
          } catch {
            // ignore notification errors
          }
        }
      }
    });
    return unsub;
  }, [currentUser, activeHotelId, view, tf]);

  const pendingServiceCount = useMemo(
    () => serviceRequests.filter((r) => r.sender === 'guest' && r.status === 'pending').length,
    [serviceRequests]
  );

  const openRequestsByRoom = useMemo(() => {
    const map: Record<string, number> = {};
    serviceRequests.forEach((r) => {
      if (r.sender === 'guest' && (r.status === 'pending' || r.status === 'in_progress')) {
        const key = r.roomNumber.trim().toUpperCase();
        map[key] = (map[key] || 0) + 1;
      }
    });
    return map;
  }, [serviceRequests]);

  return (
    <>
      <div
        id="app-shell-root"
        data-sidebar-collapsed={sidebarCollapsed ? '1' : '0'}
        className={`flex flex-col ${
          view === 'dashboard' && appState && currentUser
            ? 'h-[100dvh] overflow-hidden lg:h-auto lg:min-h-screen lg:overflow-visible'
            : 'min-h-screen'
        }`}
      >
        {/* Top Banner */}
        <header
          className={`banner shrink-0 ${
            view === 'dashboard' && appState && currentUser
              ? 'dashboard-l-banner !rounded-none !mb-0 !py-3 !shadow-none !border-b-0'
              : 'mb-4'
          }`}
        >
          <div
            className={`${
              view === 'dashboard' && appState && currentUser
                ? 'w-full px-3 sm:px-5'
                : 'max-w-7xl mx-auto px-3 sm:px-4'
            } flex justify-between items-center flex-wrap sm:flex-nowrap gap-2 sm:gap-3`}
          >
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <HotelIconImg
                brand={brand}
                alt={activeHotelName}
                className="w-10 h-10 rounded-xl object-cover bg-[#0f172a] border border-white/25 shrink-0"
              />
              <div className="min-w-0">
                <h2 className="mb-0 text-lg sm:text-2xl font-extrabold tracking-tight truncate">
                  {activeHotelName}
                </h2>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5 shrink-0 ms-auto">
              <div className="flex items-center flex-nowrap gap-1 sm:gap-2">
                {currentUser && <OfflineIndicator />}
              {currentUser && (view === 'dashboard' || view === 'admin') && (
                <button
                  type="button"
                  onClick={() => {
                    setServiceRoomFilter('');
                    setShowServiceRequestsModal(true);
                  }}
                  aria-label={t.gsHeaderBellAria}
                  title={t.gsHeaderBellAria}
                  className="relative btn bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl text-white w-[32px] h-[32px] min-h-[32px] sm:w-[38px] sm:h-[38px] sm:min-h-[38px] p-0 shrink-0 inline-flex items-center justify-center transition cursor-pointer"
                >
                  {pendingServiceCount > 0 ? (
                    <BellRing className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" />
                  ) : (
                    <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  )}
                  {pendingServiceCount > 0 && (
                    <span className="absolute -top-1 -end-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold inline-flex items-center justify-center border border-white tabular-nums">
                      {pendingServiceCount > 9 ? '9+' : pendingServiceCount}
                    </span>
                  )}
                </button>
              )}
              {currentUser && (view === 'dashboard' || view === 'admin') && (
                <ThemeSwitcherButton theme={theme} onChange={setTheme} iconOnly variant="header" />
              )}
              <LanguageSwitcherButton />
              {currentUser && (
                <button
                  type="button"
                  onClick={() => void handleRefreshData()}
                  disabled={refreshingData}
                  className="btn bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl text-white w-[32px] h-[32px] min-h-[32px] sm:w-[38px] sm:h-[38px] sm:min-h-[38px] p-0 shrink-0 inline-flex items-center justify-center transition cursor-pointer disabled:opacity-60"
                  aria-label={t.refreshDataBtn}
                  title={t.refreshDataBtn}
                >
                  <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${refreshingData ? 'animate-spin' : ''}`} />
                </button>
              )}
              {currentUser && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-grad-danger rounded-xl w-[32px] h-[32px] min-h-[32px] p-0 sm:w-auto sm:h-[38px] sm:min-h-[38px] sm:px-3 sm:py-1.5 text-xs shrink-0 inline-flex items-center justify-center gap-1.5"
                  aria-label={t.logoutBtn}
                  title={t.logoutBtn}
                >
                  <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span className="hidden sm:inline">{t.logoutBtn}</span>
                </button>
              )}
              </div>
              {currentUser && (
                <div className="inline-flex items-center gap-1.5 rounded-md bg-white/12 border border-white/15 px-2 py-0.5 text-[11px] font-bold text-sky-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>{currentUser.role === 'ADMIN' ? t.loginAdminLabel : currentUser.name}</span>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main
          className={`flex-1 ${
            view === 'dashboard' && appState && currentUser
              ? 'flex flex-col min-h-0 overflow-hidden pb-16 md:pb-0 lg:overflow-visible'
              : showMobileBottomNav
                ? 'pb-20 md:pb-6'
                : 'pb-6'
          }`}
        >
          {view === 'loading' && (
            <div className="max-w-md mx-auto mt-16 p-8 text-center">
              <div className="w-10 h-10 border-4 border-[var(--theme-accent-primary)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm font-bold text-[var(--theme-text-muted)]">{t.syncingData}</p>
            </div>
          )}

          {/* Welcome View (First-time launch without hotel param or active Google user) */}
          {view === 'welcome' && (
            <div className="max-w-md mx-auto px-4 pt-8">
              <div className="card-custom p-6 sm:p-8 text-center space-y-4">
                <img
                  src={PROGRAM_ICON_URL}
                  alt={t.defaultBrandTitle}
                  className="w-16 h-16 rounded-2xl mx-auto object-cover shadow-md border border-[var(--theme-border-soft)]"
                />
                <h4 className="font-extrabold text-xl text-[var(--theme-accent-primary)] mb-0">
                  {t.welcomeTitle}
                </h4>
                <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed">
                  {t.welcomeDesc}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleGoogleConnect(false)}
                  className="btn-grad-primary w-full py-3 text-sm font-extrabold min-h-[46px]"
                >
                  {t.welcomeGoogleBtn}
                </button>
              </div>
            </div>
          )}

          {/* Setup View (1:1 Index.html #setupView) */}
          {view === 'setup' &&
            (!setupShowcaseSeen ? (
              <Suspense fallback={null}>
                <HotelSetupShowcase onComplete={handleCompleteSetupShowcase} />
              </Suspense>
            ) : (
            <div className="max-w-xl mx-auto px-4 pt-4">
              <form onSubmit={handleSetupSubmit} className="card-custom p-6 space-y-3 text-sm">
                <h4 className="text-center font-extrabold text-xl text-[var(--theme-accent-primary)] mb-1">
                  {t.setupHeader}
                </h4>
                <p className="text-[var(--theme-text-muted)] text-center text-xs mb-2">
                  {t.setupSubheader}
                </p>

                <div className="hotel-subtle-box p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-xs">
                      <div className="font-bold">{t.setupOwnerGoogle}</div>
                      <div className="text-[var(--theme-text-muted)] font-mono-nums" dir="ltr">
                        {googleAuth.signedIn ? googleAuth.email : t.setupNotLinked}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleGoogleConnect(googleAuth.signedIn)}
                      className="btn-grad-secondary px-3 py-1.5 text-xs font-bold"
                    >
                      {googleAuth.signedIn ? t.setupChangeAccount : t.setupLinkGoogle}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    {t.setupHotelName} <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={setupHotelName}
                    onChange={(e) => setSetupHotelName(e.target.value)}
                    placeholder={t.setupHotelNamePh}
                    className="hotel-input w-full px-3.5 py-2.5"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">{t.setupAddress}</label>
                  <input
                    type="text"
                    value={setupHotelAddress}
                    onChange={(e) => setSetupHotelAddress(e.target.value)}
                    placeholder={t.setupAddressPh}
                    className="hotel-input w-full px-3.5 py-2.5"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-bold mb-1">{t.setupPhone1}</label>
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
                    <label className="block text-xs font-bold mb-1">{t.setupPhone2}</label>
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
                    <label className="block text-xs font-bold mb-1">{t.setupPhone3}</label>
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
                  <label className="block text-xs font-bold mb-1">{t.setupWhatsappInternal}</label>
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
                  <label className="block text-xs font-bold mb-1">{t.setupEmail}</label>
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
                    {t.setupAdminPass} <span className="text-rose-600">*</span>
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
                  {t.setupSaveAndStart}
                </button>
              </form>
            </div>
            ))}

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
                    <h4 className="font-extrabold text-lg mb-0">{t.loginStaffHeader}</h4>
                    <button
                      type="button"
                      onClick={() => setView('public')}
                      className="px-3 py-1.5 rounded-xl border border-[var(--theme-border-accent)] text-xs font-bold cursor-pointer"
                    >
                      {t.homeBtn}
                    </button>
                  </div>
                  <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed">
                    {t.loginGoogleDesc}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleGoogleConnect(false)}
                    className="btn-grad-primary w-full py-2.5 text-sm min-h-[46px]"
                  >
                    {t.welcomeGoogleBtn}
                  </button>
                </div>
              ) : !googleAuth.authorized ? (
                <div className="card-custom p-6 space-y-4 text-sm text-center">
                  <div className="flex justify-between items-center mb-1">
                    <h4 className="font-extrabold text-lg mb-0">{t.loginUnauthorizedTitle}</h4>
                    <button
                      type="button"
                      onClick={() => setView('public')}
                      className="px-3 py-1.5 rounded-xl border border-[var(--theme-border-accent)] text-xs font-bold cursor-pointer"
                    >
                      {t.homeBtn}
                    </button>
                  </div>
                  <p className="text-xs text-rose-600 font-bold" dir="ltr">
                    {googleAuth.email}
                  </p>
                  <p className="text-xs text-[var(--theme-text-muted)]">
                    {t.loginUnauthorizedDesc}
                  </p>
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleGoogleConnect(true)}
                      className="btn-grad-primary w-full py-2.5 text-sm min-h-[46px]"
                    >
                      {t.loginSwitchGoogle}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        authHelpers.resetActiveHotelSelection();
                        await loadBootstrap();
                      }}
                      className="btn-grad-secondary w-full py-2.5 text-xs min-h-[42px]"
                    >
                      {t.loginGoMyHotel}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleLoginSubmit} className="card-custom p-6 space-y-4 text-sm">
                  <div className="flex justify-between items-center mb-1">
                    <h4 className="font-extrabold text-lg mb-0">{t.loginFormTitle}</h4>
                    <button
                      type="button"
                      onClick={() => setView('public')}
                      className="px-3 py-1.5 rounded-xl border border-[var(--theme-border-accent)] text-xs font-bold cursor-pointer"
                    >
                      {t.homeBtn}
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
                      {t.loginSwitchShort}
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">{t.loginAccountLabel}</label>
                    <select
                      value={loginUser}
                      onChange={(e) => setLoginUser(e.target.value)}
                      className="hotel-select w-full px-3.5 py-2.5"
                    >
                      <option value="__ADMIN__">{t.loginAdminLabel}</option>
                      {(publicState?.employees || []).map((emp) => (
                        <option key={emp.name} value={emp.name}>
                          {emp.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">{t.loginPasswordLabel}</label>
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
                    {t.loginSubmitBtn}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* License Expired View */}
          {view === 'expired' && (() => {
            const expiredHotelId = appState?.hotelId || publicState?.hotelId || '';
            const expiredHotelUrl =
              appState?.appWebUrl ||
              publicState?.appWebUrl ||
              (expiredHotelId
                ? `${window.location.origin}/?hotel=${encodeURIComponent(expiredHotelId)}`
                : window.location.href);
            const supportWaDigits = formatWhatsappPhone(PROGRAM_SUPPORT_PHONE_DISPLAY);
            const supportWaMsg = tf('expiredWhatsappMsg', {
              hotelName: activeHotelName,
              hotelId: expiredHotelId || '-',
              url: expiredHotelUrl,
            });
            const supportWaHref = `https://wa.me/${supportWaDigits}?text=${encodeURIComponent(supportWaMsg)}`;

            return (
              <div className="max-w-lg mx-auto px-4 pt-10">
                <div className="card-custom p-6 sm:p-8 text-center space-y-4">
                  <ShieldAlert className="w-11 h-11 text-rose-600 mx-auto" />
                  <h3 className="text-rose-600 font-extrabold text-xl">{t.expiredTitle}</h3>
                  <p className="text-sm text-[var(--theme-text-muted)] leading-relaxed">
                    {expiredMessage ? trError(expiredMessage) : t.expiredDefaultMsg}
                  </p>

                  <div className="flex items-center justify-center pt-1">
                    <a
                      href={supportWaHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-grad-success w-full sm:w-auto px-6 py-2.5 text-sm min-h-[44px]"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>{t.expiredSendWhatsappBtn}</span>
                    </a>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Staff & Admin Room Dashboard with Always-Visible Unified Collapsible Sidebar */}
          {view === 'dashboard' && appState && currentUser && (() => {
            const closeDrawerAnd = (fn: () => void) => () => {
              if (typeof window !== 'undefined' && window.innerWidth < 768) {
                setSidebarCollapsed(true);
              }
              fn();
            };

            const renderSidebarNav = (expanded: boolean) => {
              type SidebarGroupKey = 'status' | 'prep' | 'moves' | 'groups' | 'followup' | 'admin';

              const itemBase = expanded
                ? 'w-full min-h-[40px] md:min-h-[36px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs font-bold transition cursor-pointer'
                : 'w-9 h-9 mx-auto rounded-xl flex items-center justify-center transition cursor-pointer relative shrink-0';

              const subItemBase =
                'w-full min-h-[38px] md:min-h-[34px] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs font-semibold transition cursor-pointer';

              const toggleGroup = (key: SidebarGroupKey) => {
                if (!expanded) {
                  setSidebarCollapsed(false);
                  if (typeof window !== 'undefined' && window.innerWidth >= 768) {
                    try {
                      localStorage.setItem('rtm_sidebar_collapsed', '0');
                    } catch {
                      // ignore storage restrictions
                    }
                  }
                  setOpenSidebarGroup(key);
                  return;
                }
                setOpenSidebarGroup((prev) => (prev === key ? null : key));
              };

              const renderGroupButton = (opts: {
                key: SidebarGroupKey;
                label: string;
                icon: React.ReactNode;
                iconColor: string;
                hasAlertDot?: boolean;
                isActiveHighlight?: boolean;
                children: React.ReactNode;
              }) => {
                const isOpen = expanded && openSidebarGroup === opts.key;
                return (
                  <div key={opts.key} className="space-y-0.5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      title={!expanded ? opts.label : undefined}
                      aria-label={opts.label}
                      onClick={() => toggleGroup(opts.key)}
                      className={`${itemBase} ${
                        isOpen || opts.isActiveHighlight
                          ? 'bg-white/20 text-white border border-white/30 shadow-sm'
                          : 'text-white/90 hover:bg-white/15 hover:text-white border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className={`shrink-0 ${isOpen ? 'text-white' : opts.iconColor}`}>
                          {opts.icon}
                        </span>
                        {expanded && <span className="truncate">{opts.label}</span>}
                      </span>
                      {expanded ? (
                        <span className="flex items-center gap-1.5 shrink-0">
                          {opts.hasAlertDot && (
                            <span className="w-2 h-2 rounded-full bg-rose-400 ring-1 ring-white/70" />
                          )}
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5 text-white/90" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-white/70" />
                          )}
                        </span>
                      ) : (
                        opts.hasAlertDot && (
                          <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-rose-400 ring-1 ring-white/70" />
                        )
                      )}
                    </button>
                    {isOpen && (
                      <div className="ms-3 ps-2 border-s border-white/20 space-y-0.5 py-0.5">
                        {opts.children}
                      </div>
                    )}
                  </div>
                );
              };

              const renderStatusItem = (opts: {
                key: StatusFilter;
                label: string;
                count: number;
                icon: React.ReactNode;
                iconColor: string;
                badgeClass?: string;
                tooltip?: string;
              }) => {
                const active = statusFilter === opts.key;
                const fullTitle = opts.tooltip || `${opts.label} (${opts.count})`;
                return (
                  <button
                    type="button"
                    key={opts.key}
                    onClick={() => handleSelectStatusFilter(opts.key)}
                    title={opts.tooltip}
                    aria-label={fullTitle}
                    className={`${subItemBase} ${
                      active
                        ? 'bg-white/25 text-white border border-white/35 shadow-sm'
                        : 'text-white/90 hover:bg-white/15 hover:text-white border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className={`shrink-0 ${active ? 'text-white' : opts.iconColor}`}>
                        {opts.icon}
                      </span>
                      <span className="truncate">{opts.label}</span>
                    </span>
                    <span
                      className={`shrink-0 text-[11px] font-extrabold tabular-nums px-1.5 py-0.5 rounded-md ${
                        active
                          ? 'bg-white/25 text-white'
                          : opts.badgeClass || 'bg-black/25 text-white'
                      }`}
                    >
                      {opts.count}
                    </span>
                  </button>
                );
              };

              const renderActionItem = (opts: {
                key: string;
                label: string;
                icon: React.ReactNode;
                iconColor: string;
                active?: boolean;
                disabled?: boolean;
                title?: string;
                nested?: boolean;
                onClick: () => void;
              }) => (
                <button
                  type="button"
                  key={opts.key}
                  disabled={opts.disabled}
                  onClick={closeDrawerAnd(opts.onClick)}
                  title={opts.title || opts.label}
                  aria-label={opts.label}
                  className={`${opts.nested ? subItemBase : itemBase} disabled:opacity-50 ${
                    opts.active
                      ? 'bg-emerald-500/90 text-white border border-emerald-200/40 shadow-sm'
                      : 'text-white/90 hover:bg-white/15 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className={`shrink-0 ${opts.active ? 'text-white' : opts.iconColor}`}>
                      {opts.icon}
                    </span>
                    {(expanded || opts.nested) && <span className="truncate">{opts.label}</span>}
                  </span>
                </button>
              );

              const dueTooltip =
                stats.dueCheckout > 0
                  ? tf('dashDueLine', { today: stats.dueTodayCount, overdue: stats.overdueCount })
                  : t.dashDueZero;

              const statusGroupActive =
                statusFilter === 'AVAILABLE' ||
                statusFilter === 'OCCUPIED' ||
                statusFilter === 'RESERVED';
              const prepGroupActive =
                statusFilter === 'CLEANING' ||
                statusFilter === 'MAINTENANCE' ||
                statusFilter === 'DUE_CHECKOUT';

              return (
                <nav
                  className={`flex-1 sidebar-scroll-hidden overflow-x-hidden ${
                    expanded
                      ? 'overflow-y-auto px-2 pb-3 space-y-1'
                      : 'overflow-hidden px-1.5 pb-2 flex flex-col gap-1'
                  }`}
                  aria-label={t.dashTitle}
                >
                  {/* Mobile-only Search/Filters Toggle above View Toggle */}
                  <button
                    type="button"
                    onClick={closeDrawerAnd(() => setMobileFiltersOpen((v) => !v))}
                    aria-expanded={mobileFiltersOpen}
                    aria-label={t.dashSearchPh.split(' ')[0]}
                    title={t.dashSearchPh.split(' ')[0]}
                    className={`md:hidden ${itemBase} ${
                      mobileFiltersOpen ||
                      searchQuery.trim().length > 0 ||
                      companyFilter !== 'ALL' ||
                      roomTypeFilter !== 'ALL'
                        ? 'bg-sky-500/90 text-white border border-sky-200/40 shadow-sm'
                        : 'text-white/90 hover:bg-white/15 hover:text-white border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`shrink-0 ${
                          mobileFiltersOpen ||
                          searchQuery.trim().length > 0 ||
                          companyFilter !== 'ALL' ||
                          roomTypeFilter !== 'ALL'
                            ? 'text-white'
                            : 'text-sky-200'
                        }`}
                      >
                        <Search className="w-4 h-4" />
                      </span>
                      {expanded && <span className="truncate">{t.dashSearchPh.split(' ')[0]}</span>}
                    </span>
                  </button>

                  {/* Top Direct View Control + Undo directly under view toggle */}
                  {hasAnyFloorAssigned &&
                    renderActionItem({
                      key: 'toggle-floor-view',
                      label: groupByFloor ? t.adminFloorGridBtn : t.adminFloorGroupBtn,
                      icon: groupByFloor ? (
                        <LayoutGrid className="w-4 h-4" />
                      ) : (
                        <Layers className="w-4 h-4" />
                      ),
                      iconColor: 'text-emerald-300',
                      active: groupByFloor,
                      onClick: () => {
                        setGroupByFloor((v) => !v);
                        setExpandedFloorKey(null);
                      },
                    })}
                  {undoItem &&
                    renderActionItem({
                      key: 'undo-last',
                      label: t.dashUndoBtn,
                      icon: <RotateCcw className="w-4 h-4" />,
                      iconColor: 'text-amber-200',
                      disabled: busy,
                      title: undoItem.label,
                      onClick: () => void handleUndoLast(),
                    })}

                  <div
                    className={`${
                      hasAnyFloorAssigned || undoItem ? 'block' : 'block md:hidden'
                    } my-1 mx-2 border-t border-white/20 shrink-0`}
                  />

                  {/* 1. حالات الغرف */}
                  {renderGroupButton({
                    key: 'status',
                    label: t.dashStatusBoxTitle,
                    icon: <DoorOpen className="w-4 h-4" />,
                    iconColor: 'text-emerald-300',
                    isActiveHighlight: statusGroupActive,
                    children: (
                      <>
                        {renderStatusItem({
                          key: 'ALL',
                          label: t.sidebarAllRooms,
                          count: stats.total,
                          icon: <LayoutGrid className="w-4 h-4" />,
                          iconColor: 'text-sky-200',
                        })}
                        {renderStatusItem({
                          key: 'AVAILABLE',
                          label: trStatus('متاحة'),
                          count: stats.available,
                          icon: <DoorOpen className="w-4 h-4" />,
                          iconColor: 'text-emerald-300',
                          badgeClass: 'bg-emerald-500/30 text-white border border-emerald-200/30',
                        })}
                        {renderStatusItem({
                          key: 'OCCUPIED',
                          label: trStatus('مشغولة'),
                          count: stats.occupied,
                          icon: <UserCheck className="w-4 h-4" />,
                          iconColor: 'text-rose-200',
                          badgeClass: 'bg-rose-500/35 text-white border border-rose-200/30',
                        })}
                        {renderStatusItem({
                          key: 'RESERVED',
                          label: t.sidebarReserved,
                          count: stats.reserved,
                          icon: <Bookmark className="w-4 h-4" />,
                          iconColor: 'text-amber-200',
                          badgeClass: 'bg-amber-400/30 text-white border border-amber-100/30',
                        })}
                      </>
                    ),
                  })}

                  {/* 2. التجهيز والمتابعة */}
                  {renderGroupButton({
                    key: 'prep',
                    label: t.dashPrepBoxTitle,
                    icon: <Sparkles className="w-4 h-4" />,
                    iconColor: 'text-sky-300',
                    hasAlertDot: stats.overdueCount > 0,
                    isActiveHighlight: prepGroupActive,
                    children: (
                      <>
                        {renderStatusItem({
                          key: 'CLEANING',
                          label: trStatus('تحت التنظيف'),
                          count: stats.cleaning,
                          icon: <Sparkles className="w-4 h-4" />,
                          iconColor: 'text-sky-300',
                          badgeClass: 'bg-sky-500/30 text-white border border-sky-200/30',
                        })}
                        {renderStatusItem({
                          key: 'MAINTENANCE',
                          label: trStatus('تحت الصيانة'),
                          count: stats.maintenance,
                          icon: <Wrench className="w-4 h-4" />,
                          iconColor: 'text-slate-200',
                        })}
                        {renderStatusItem({
                          key: 'DUE_CHECKOUT',
                          label: t.adminSumDueToday,
                          count: stats.dueCheckout,
                          icon: <Clock className="w-4 h-4" />,
                          iconColor: stats.overdueCount > 0 ? 'text-rose-200' : 'text-amber-200',
                          badgeClass:
                            stats.overdueCount > 0
                              ? 'bg-rose-500/80 text-white'
                              : stats.dueCheckout > 0
                                ? 'bg-amber-300/90 text-slate-950'
                                : undefined,
                          tooltip: dueTooltip,
                        })}
                      </>
                    ),
                  })}

                  {/* 3. التنقلات */}
                  {renderGroupButton({
                    key: 'moves',
                    label: t.dashMovesOnlyBoxTitle,
                    icon: <ArrowLeftRight className="w-4 h-4" />,
                    iconColor: 'text-indigo-200',
                    children: (
                      <>
                        {renderActionItem({
                          key: 'transfer-guest',
                          label: t.dashTransferGuestBtn,
                          icon: <ArrowLeftRight className="w-4 h-4" />,
                          iconColor: 'text-indigo-200',
                          nested: true,
                          onClick: () => setShowTransferGuest(true),
                        })}
                        {renderActionItem({
                          key: 'transfer-res',
                          label: t.dashTransferResBtn,
                          icon: <Bookmark className="w-4 h-4" />,
                          iconColor: 'text-orange-200',
                          nested: true,
                          onClick: () => setShowTransferRes(true),
                        })}
                      </>
                    ),
                  })}

                  {/* 4. الكروبات والشركات */}
                  {renderGroupButton({
                    key: 'groups',
                    label: t.dashGroupsBoxTitle,
                    icon: <Briefcase className="w-4 h-4" />,
                    iconColor: 'text-teal-200',
                    isActiveHighlight: companyFilter !== 'ALL',
                    children: (
                      <>
                        {renderActionItem({
                          key: 'group-checkout',
                          label: t.dashGroupCheckoutBtn,
                          icon: <UserMinus className="w-4 h-4" />,
                          iconColor: 'text-rose-200',
                          nested: true,
                          onClick: () => setShowGroupCheckout(true),
                        })}
                        {renderActionItem({
                          key: 'archived-groups',
                          label: t.dashArchivedGroupsBtn,
                          icon: <Archive className="w-4 h-4" />,
                          iconColor: 'text-teal-200',
                          nested: true,
                          onClick: () => setShowArchivedGroups(true),
                        })}
                        {companyFilter !== 'ALL' &&
                          renderActionItem({
                            key: 'group-report',
                            label: t.dashGroupReportBtn,
                            icon: <Briefcase className="w-4 h-4" />,
                            iconColor: 'text-sky-200',
                            nested: true,
                            onClick: () => setShowGroupReport(true),
                          })}
                      </>
                    ),
                  })}

                  {/* 5. المتابعة والمصاريف */}
                  {renderGroupButton({
                    key: 'followup',
                    label: t.dashFollowupExpBoxTitle,
                    icon: <Receipt className="w-4 h-4" />,
                    iconColor: 'text-amber-200',
                    children: (
                      <>
                        {renderActionItem({
                          key: 'hotel-map',
                          label: t.dashHotelStatusBtn,
                          icon: <MapIcon className="w-4 h-4" />,
                          iconColor: 'text-sky-300',
                          nested: true,
                          onClick: () => setShowHotelMap(true),
                        })}
                        {renderActionItem({
                          key: 'daily-expenses',
                          label: t.dashDailyExpensesBtn,
                          icon: <Receipt className="w-4 h-4" />,
                          iconColor: 'text-amber-200',
                          nested: true,
                          onClick: () => setShowDailyExpense(true),
                        })}
                      </>
                    ),
                  })}

                  {/* 6. الإدارة (Admin Only) */}
                  {currentUser.role === 'ADMIN' &&
                    renderGroupButton({
                      key: 'admin',
                      label: t.sidebarAdminGroup,
                      icon: <Settings className="w-4 h-4" />,
                      iconColor: 'text-white',
                      children: renderActionItem({
                        key: 'admin-console',
                        label: t.dashAdminBtn,
                        icon: <Settings className="w-4 h-4" />,
                        iconColor: 'text-white',
                        nested: true,
                        onClick: () => setView('admin'),
                      }),
                    })}
                </nav>
              );
            };

            return (
              <div className="flex-1 min-h-0 w-full flex items-stretch gap-0 overflow-hidden lg:overflow-visible">
                {/* Always-Visible Unified Collapsible Sidebar (Icons-only rail by default on mobile) */}
                <div
                  className={`shrink-0 relative transition-[width] duration-200 ${
                    sidebarCollapsed ? 'w-[54px] md:w-[64px]' : 'w-[54px] md:w-[252px]'
                  }`}
                >
                  {!sidebarCollapsed && (
                    <div
                      className="fixed inset-0 z-30 bg-black/45 md:hidden"
                      onClick={() => setSidebarCollapsed(true)}
                      aria-hidden="true"
                    />
                  )}
                  <aside
                    className={`sidebar-theme-bg border-e border-white/20 flex flex-col overflow-hidden transition-[width] duration-200 ${
                      sidebarCollapsed
                        ? 'w-full h-full'
                        : 'fixed inset-y-0 start-0 z-40 w-[256px] max-w-[82vw] shadow-2xl md:static md:w-full md:h-full md:max-w-none md:shadow-none'
                    }`}
                  >
                    <div className="sticky top-0 max-h-screen flex flex-col w-full h-full lg:h-auto overflow-hidden">
                      <div
                        className={`h-[52px] md:h-[92px] shrink-0 box-border flex items-center border-b border-white/20 ${
                          sidebarCollapsed
                            ? 'justify-center px-1.5 md:px-3'
                            : 'justify-between gap-2 px-3'
                        }`}
                      >
                        {!sidebarCollapsed && (
                          <span className="text-xs font-extrabold text-white truncate">
                            {t.dashTitle}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={toggleSidebarCollapsed}
                          aria-label={sidebarCollapsed ? t.sidebarExpandBtn : t.sidebarCollapseBtn}
                          title={sidebarCollapsed ? t.sidebarExpandBtn : t.sidebarCollapseBtn}
                          className="w-8 h-8 rounded-lg border border-white/25 bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center shrink-0 cursor-pointer transition"
                        >
                          {isRtl ? (
                            sidebarCollapsed ? (
                              <PanelRightOpen className="w-4 h-4" />
                            ) : (
                              <PanelRightClose className="w-4 h-4" />
                            )
                          ) : sidebarCollapsed ? (
                            <PanelLeftOpen className="w-4 h-4" />
                          ) : (
                            <PanelLeftClose className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <div
                        className={`${
                          sidebarCollapsed ? 'pt-1.5' : 'pt-2 pb-16 md:pb-0'
                        } flex-1 flex flex-col min-h-0 overflow-hidden`}
                      >
                        {renderSidebarNav(!sidebarCollapsed)}
                      </div>
                    </div>
                  </aside>
                </div>

                {/* Main Workspace: Scrollable on mobile/tablet while banner & sidebar stay fixed */}
                <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-y-auto overscroll-y-contain lg:overflow-visible">
                  <div
                    className={`lg:sticky lg:top-0 z-10 md:h-[92px] shrink-0 box-border flex flex-col justify-center ${
                      mobileFiltersOpen ? 'gap-2' : 'gap-0'
                    } md:gap-2 bg-[var(--app-surface)] border-b border-[var(--theme-border-soft)] px-3 sm:px-5 py-2 md:py-0`}
                  >
                    {/* Compact Rounded Stats Buttons: Grid on mobile, horizontal on desktop */}
                    <div
                      className="grid grid-cols-2 gap-1.5 md:flex md:flex-row md:items-center md:gap-1.5"
                      aria-label={t.dashStatusBoxTitle}
                    >
                      {(
                        [
                          {
                            key: 'AVAILABLE' as StatusFilter,
                            label: trStatus('متاحة'),
                            count: stats.available,
                            dot: 'bg-emerald-500',
                            activeCls:
                              'bg-emerald-500/15 border-emerald-500/50 text-emerald-800 dark:text-emerald-200',
                            spanCls: '',
                          },
                          {
                            key: 'OCCUPIED' as StatusFilter,
                            label: trStatus('مشغولة'),
                            count: stats.occupied,
                            dot: 'bg-rose-500',
                            activeCls:
                              'bg-rose-500/15 border-rose-500/50 text-rose-800 dark:text-rose-200',
                            spanCls: '',
                          },
                          {
                            key: 'RESERVED' as StatusFilter,
                            label: t.sidebarReserved,
                            count: stats.reserved,
                            dot: 'bg-amber-400',
                            activeCls:
                              'bg-amber-400/20 border-amber-500/50 text-amber-900 dark:text-amber-200',
                            spanCls: '',
                          },
                          {
                            key: 'CLEANING' as StatusFilter,
                            label: trStatus('تحت التنظيف'),
                            count: stats.cleaning,
                            dot: 'bg-sky-500',
                            activeCls:
                              'bg-sky-500/15 border-sky-500/50 text-sky-800 dark:text-sky-200',
                            spanCls: '',
                          },
                          {
                            key: 'MAINTENANCE' as StatusFilter,
                            label: trStatus('تحت الصيانة'),
                            count: stats.maintenance,
                            dot: 'bg-slate-500',
                            activeCls:
                              'bg-slate-500/15 border-slate-500/50 text-slate-800 dark:text-slate-200',
                            spanCls: 'col-span-2 md:col-span-1',
                          },
                        ] as const
                      ).map((item) => {
                        const isActive = statusFilter === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() =>
                              isActive
                                ? handleResetAllFilters()
                                : handleSelectStatusFilter(item.key)
                            }
                            aria-pressed={isActive}
                            className={`${item.spanCls} inline-flex items-center justify-between md:justify-start gap-1.5 px-2.5 py-1 md:h-[28px] md:py-0 rounded-xl border text-[11px] font-bold transition cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
                              isActive
                                ? item.activeCls
                                : 'bg-[var(--theme-surface-light)] border-[var(--theme-border-soft)] text-[var(--theme-text-main)] hover:border-[var(--theme-border-accent)]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                              <span className="truncate">{item.label}</span>
                            </span>
                            <span className="font-extrabold tabular-nums">{item.count}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Search & Filters Row (hidden on mobile until search icon toggled) */}
                    <div
                      className={`${
                        mobileFiltersOpen ? 'grid' : 'hidden'
                      } md:grid w-full grid-cols-1 md:grid-cols-12 gap-2 items-center`}
                    >
                      <div className="md:col-span-5 relative">
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => handleSearchQueryChange(e.target.value)}
                          placeholder={t.dashSearchPh}
                          className="hotel-input w-full h-[38px] ps-3.5 pe-9 py-0 text-sm"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => handleSearchQueryChange('')}
                            aria-label={t.dashClearSearchAria}
                            className="absolute end-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-extrabold flex items-center justify-center cursor-pointer"
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      <div className="md:col-span-4">
                        <select
                          value={companyFilter}
                          onChange={(e) => handleSelectCompanyFilter(e.target.value)}
                          className="hotel-select w-full h-[38px] px-3 py-0 text-xs font-bold"
                        >
                          <option value="ALL">{t.dashAllCompanies}</option>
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
                          onChange={(e) => handleSelectRoomTypeFilter(e.target.value)}
                          className="hotel-select w-full h-[38px] px-3 py-0 text-xs font-bold"
                        >
                          <option value="ALL">{t.dashAllRoomTypes}</option>
                          {ROOM_TYPES_LIST.map((rt) => (
                            <option key={rt} value={rt}>
                              {tf('dashRoomTypeAvailSuffix', { type: trType(rt) })}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Rooms Grid / Grouped by Floor */}
                  <div className="flex-1 p-3 sm:p-5">
                  {hasActiveFilter && (() => {
                    const activeLabel = searchQuery.trim()
                      ? `${t.dashSearchPh.split(' ')[0]}: "${searchQuery.trim()}"`
                      : companyFilter !== 'ALL'
                        ? companyFilter
                        : roomTypeFilter !== 'ALL'
                          ? trType(roomTypeFilter)
                          : statusFilter === 'AVAILABLE'
                            ? trStatus('متاحة')
                            : statusFilter === 'OCCUPIED'
                              ? trStatus('مشغولة')
                              : statusFilter === 'RESERVED'
                                ? t.sidebarReserved
                                : statusFilter === 'CLEANING'
                                  ? trStatus('تحت التنظيف')
                                  : statusFilter === 'MAINTENANCE'
                                    ? trStatus('تحت الصيانة')
                                    : t.adminSumDueToday;

                    return (
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] px-3 py-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-extrabold text-[var(--theme-text-main)] truncate">
                            {activeLabel}
                          </span>
                          <span className="shrink-0 text-[11px] font-extrabold tabular-nums px-2 py-0.5 rounded-md bg-[var(--app-surface)] border border-[var(--theme-border-soft)] text-[var(--theme-text-muted)]">
                            {filteredRooms.length}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleResetAllFilters}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--theme-accent-primary)] hover:opacity-90 text-white text-xs font-extrabold cursor-pointer transition shrink-0"
                        >
                          {isRtl ? (
                            <ArrowRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowLeft className="w-3.5 h-3.5" />
                          )}
                          <span>{t.back}</span>
                        </button>
                      </div>
                    );
                  })()}
                  {filteredRooms.length === 0 ? (
                <div className="card-custom p-12 text-center space-y-2">
                  <BedDouble className="w-10 h-10 text-[var(--theme-text-muted)] mx-auto" />
                  <p className="text-sm font-bold">
                    {rooms.length === 0 ? t.dashEmptyRoomsAddHint : t.dashNoMatchingRooms}
                  </p>
                </div>
              ) : (() => {
                const renderRoomCard = (rm: RoomData) => {
                  const st = String(rm.status || 'متاحة').trim();
                  const isOcc = st === 'مشغولة';
                  const isClean = st === 'تحت التنظيف';
                  const isMaint = st === 'تحت الصيانة';
                  const isRes = rm.hasBooking;
                  const dueSt = getRoomDueStatus(rm, todayIso);
                  const pricing = computeStoredRoomPricing(rm);
                  const cleanFloor = normalizeFloorValue(rm.floor);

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
                    ? trStatus('تحت الصيانة')
                    : isClean
                      ? trStatus('تحت التنظيف')
                      : isOcc
                        ? trStatus('مشغولة')
                        : isRes
                          ? trStatus('محجوزة')
                          : trStatus('متاحة');

                  return (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => setSelectedRoom(rm)}
                      className={`room-card ${cardVariant} p-4 text-start flex flex-col justify-between gap-2`}
                    >
                      <div className="w-full">
                        <div className="flex justify-between items-center gap-2 mb-1.5">
                          <h5 className="text-lg font-extrabold mb-0 tabular-nums">
                            {t.publicRoomUnit} {rm.number}
                          </h5>
                          <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold ${badgeCls}`}>
                            {statusLabel}
                          </span>
                        </div>

                        <div className="text-xs font-semibold text-[var(--theme-text-muted)] mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>
                            {trType(rm.type)} • {tf('publicBedsCountLabel', { beds: rm.beds })}
                          </span>
                          {cleanFloor && (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[10px] font-bold text-[var(--theme-text-main)]">
                              {formatFloorLabel(cleanFloor, floorLabels)}
                            </span>
                          )}
                        </div>

                        {isOcc && (
                          <div className="space-y-1 text-xs border-t border-black/10 dark:border-white/10 pt-2">
                            <div className="font-extrabold truncate">
                              {t.dashGuestPrefix} {rm.guestName || t.dashResidentFallback}
                            </div>
                            {rm.companyName && (
                              <div className="group-badge-pill">
                                <Briefcase className="w-3.5 h-3.5" />
                                <span>{rm.companyName}</span>
                              </div>
                            )}
                            <div className="text-[var(--theme-text-muted)] tabular-nums">
                              {rm.fromDate || '-'} {isRtl ? '←' : '→'} {rm.toDate || '-'} (
                              {rm.nights || 0} {t.nightSingle})
                            </div>
                            {dueSt && (
                              <div
                                className={`due-checkout-pill ${
                                  dueSt === 'overdue' ? 'is-overdue' : 'is-today'
                                }`}
                              >
                                <Clock className="w-3 h-3" />
                                <span>
                                  {dueSt === 'overdue' ? t.dashDueOverdue : t.dashDueToday}
                                </span>
                              </div>
                            )}
                            {!rm.companyName && pricing.remainingAmount > 0 && (
                              <div className="font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                                {t.dashRemainingPrefix} {pricing.remainingAmount.toLocaleString()}{' '}
                                {t.currencyIqd}
                              </div>
                            )}
                            {(openRequestsByRoom[rm.number.trim().toUpperCase()] || 0) > 0 && (
                              <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[11px] font-extrabold tabular-nums">
                                <BellRing className="w-3 h-3" />
                                <span>
                                  {tf('gsRoomBadgeShort', {
                                    count: openRequestsByRoom[rm.number.trim().toUpperCase()],
                                  })}
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {!isOcc && !isMaint && !isClean && !isRes && (
                          <div className="text-[11px] text-[var(--theme-text-muted)] font-semibold pt-1">
                            {t.dashManageStayHint}
                          </div>
                        )}

                        {isClean && (
                          <div className="text-xs text-sky-700 dark:text-sky-300 font-bold flex items-center gap-1.5 pt-1">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{t.dashWaitingCleanHint}</span>
                          </div>
                        )}

                        {isMaint && (
                          <div className="text-xs text-slate-600 dark:text-slate-300 font-bold flex items-center gap-1.5 pt-1">
                            <Wrench className="w-3.5 h-3.5" />
                            <span>{t.dashMaintDisabledHint}</span>
                          </div>
                        )}

                        {isRes && (
                          <div className="booking-alert-pill">
                            <Bookmark className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {t.dashBookingPill} {rm.bookingCustomer || '-'} ({rm.bookingFrom || '-'})
                            </span>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                };

                if (groupByFloor && hasAnyFloorAssigned) {
                  return (
                    <div className="space-y-2.5">
                      {groupedFilteredRooms.map((group) => {
                        const isExpanded = hasActiveFilter
                          ? !collapsedFilterFloors[group.key]
                          : expandedFloorKey === group.key;
                        return (
                          <section
                            key={group.key}
                            className={`rounded-2xl border bg-[var(--app-surface)]/60 overflow-hidden transition-colors ${
                              isExpanded
                                ? 'border-[var(--theme-accent-primary)] shadow-sm'
                                : 'border-[var(--theme-border-soft)]'
                            }`}
                          >
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() => {
                                if (hasActiveFilter) {
                                  setCollapsedFilterFloors((prev) => ({
                                    ...prev,
                                    [group.key]: !prev[group.key],
                                  }));
                                } else {
                                  setExpandedFloorKey((prev) =>
                                    prev === group.key ? null : group.key
                                  );
                                }
                              }}
                              className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-[var(--theme-surface-light)] hover:opacity-95 transition cursor-pointer"
                            >
                              <div className="flex items-center gap-2 font-extrabold text-sm text-[var(--theme-text-main)]">
                                <Layers className="w-4 h-4 text-[var(--theme-accent-primary)] shrink-0" />
                                <span>{group.label}</span>
                                <span className="text-xs font-bold text-[var(--theme-text-muted)] tabular-nums">
                                  ({group.rooms.length})
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums">
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  {group.available} {trStatus('متاحة')}
                                </span>
                                <span className="text-rose-600 dark:text-rose-400">
                                  {group.occupied} {trStatus('مشغولة')}
                                </span>
                                {group.cleaning > 0 && (
                                  <span className="text-sky-600 dark:text-sky-400">
                                    {group.cleaning} {trStatus('تحت التنظيف')}
                                  </span>
                                )}
                                {group.maintenance > 0 && (
                                  <span className="text-slate-600 dark:text-slate-300">
                                    {group.maintenance} {trStatus('تحت الصيانة')}
                                  </span>
                                )}
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4 text-[var(--theme-accent-primary)] shrink-0" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 text-[var(--theme-text-muted)] shrink-0" />
                                )}
                              </div>
                            </button>
                            {isExpanded && (
                              <div
                                className={`border-t border-[var(--theme-border-soft)] p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 ${
                                  sidebarCollapsed
                                    ? 'xl:grid-cols-4 2xl:grid-cols-5'
                                    : 'xl:grid-cols-4'
                                }`}
                              >
                                {group.rooms.map(renderRoomCard)}
                              </div>
                            )}
                          </section>
                        );
                      })}
                    </div>
                  );
                }

                return (
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 ${
                      sidebarCollapsed ? 'xl:grid-cols-4 2xl:grid-cols-5' : 'xl:grid-cols-4'
                    }`}
                  >
                    {filteredRooms.map(renderRoomCard)}
                  </div>
                );
              })()}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Admin Console View */}
          {view === 'admin' && appState && currentUser?.role === 'ADMIN' && (
            <Suspense
              fallback={
                <div className="max-w-md mx-auto mt-16 p-8 text-center">
                  <div className="w-10 h-10 border-4 border-[var(--theme-accent-primary)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                  <p className="text-sm font-bold text-[var(--theme-text-muted)]">{t.syncingData}</p>
                </div>
              }
            >
              <AdminConsole
                appState={appState}
                theme={theme}
                onThemeChange={setTheme}
                onStateUpdated={handleStateUpdated}
                onGoToDashboard={() => setView('dashboard')}
                onPrint={handleTriggerPrint}
                showAlert={showAlert}
                openServiceRequestsCount={Object.values(openRequestsByRoom).reduce(
                  (sum, n) => sum + n,
                  0
                )}
              />
            </Suspense>
          )}
        </main>

        {/* System Footer (C2 Icon 30px + 009647701608277) */}
        <SystemFooter brand={brand} />

        {/* Mobile Bottom Navigation Bar */}
        {showMobileBottomNav && (
          <nav
            className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--app-surface)] border-t border-[var(--theme-border-soft)] pb-safe shadow-lg"
            aria-label={t.mainNavAria}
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
                <span>{t.navRooms}</span>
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
                <span>{t.navMap}</span>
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
                  <span>{t.navAdmin}</span>
                </button>
              )}
            </div>
          </nav>
        )}

      {/* Room Detail Modal */}
      {selectedRoom && appState && (
        <Suspense fallback={null}>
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
          hotelId={activeHotelId}
          openServiceRequestsCount={
            openRequestsByRoom[selectedRoom.number.trim().toUpperCase()] || 0
          }
          onOpenServiceRequests={(rmNum) => {
            setServiceRoomFilter(rmNum);
            setShowServiceRequestsModal(true);
          }}
        />
        </Suspense>
      )}

      {/* Live Toast for New Guest Service Request */}
      {liveServiceToast && currentUser && (
        <div
          className={`fixed top-16 sm:top-20 end-3 sm:end-5 z-[65] max-w-sm rounded-2xl shadow-2xl border p-3.5 flex items-center gap-3 ${
            liveServiceToast.urgent
              ? 'bg-rose-600 text-white border-rose-400'
              : 'bg-[var(--theme-accent-primary)] text-white border-white/25'
          }`}
        >
          <BellRing className="w-5 h-5 shrink-0 animate-bounce" />
          <div className="min-w-0 flex-1 text-xs">
            <div className="font-extrabold truncate">
              {tf('gsNewReqToastTitle', { room: liveServiceToast.roomNumber })}
            </div>
            <div className="text-white/90 truncate">{liveServiceToast.title}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              setServiceRoomFilter(liveServiceToast.roomNumber);
              setLiveServiceToast(null);
              setShowServiceRequestsModal(true);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-white text-slate-900 text-[11px] font-extrabold shrink-0 cursor-pointer"
          >
            {t.gsOpenRequestsBtn}
          </button>
        </div>
      )}

      {/* Staff Service Requests & Notifications Modal */}
      {currentUser && activeHotelId && showServiceRequestsModal && (
        <Suspense fallback={null}>
          <ServiceRequestsModal
            open={showServiceRequestsModal}
            hotelId={activeHotelId}
            actorName={currentUser.role === 'ADMIN' ? t.loginAdminLabel : currentUser.name}
            requests={serviceRequests}
            initialRoomFilter={serviceRoomFilter}
            isAdmin={currentUser.role === 'ADMIN'}
            onClose={() => setShowServiceRequestsModal(false)}
          />
        </Suspense>
      )}

      {/* Dashboard Operational Modals */}
      {appState && currentUser && (
        <Suspense fallback={null}>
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
          <DailyExpenseModal
            open={showDailyExpense}
            brand={brand}
            employees={appState.employees}
            currentUser={currentUser}
            expenseCategories={appState.expenseCategories || []}
            onClose={() => setShowDailyExpense(false)}
            onExpenseRecorded={(nextCategories) => {
              setAppState((prev) =>
                prev ? { ...prev, expenseCategories: nextCategories } : prev
              );
              if (currentUser.role === 'ADMIN') {
                api
                  .getState()
                  .then((next) => handleStateUpdated(next))
                  .catch(() => undefined);
              }
            }}
            onPrint={handleTriggerPrint}
            showAlert={showAlert}
          />
        </Suspense>
      )}

      {/* Developer License Modal (Google-Verified Only) */}
      {showDevModal && (
        <Suspense fallback={null}>
      <DeveloperModal
        open={showDevModal}
        hotelId={appState?.hotelId || publicState?.hotelId}
        hotelName={appState?.hotelName || publicState?.hotelName}
        onClose={() => setShowDevModal(false)}
        onLicenseUpdated={() => {
          if (currentUser && appState && view !== 'expired') {
            api
              .getState()
              .then((next) => {
                if (next.isExpired) {
                  setExpiredMessage(next.message ? trError(next.message) : t.expiredDefaultMsg);
                  setView('expired');
                } else {
                  handleStateUpdated(next);
                }
              })
              .catch(() => loadBootstrap());
          } else {
            loadBootstrap();
          }
        }}
        onStateUpdated={handleStateUpdated}
        showAlert={showAlert}
      />
        </Suspense>
      )}

      {/* Global Alert */}
      <AlertModal
        alert={alert}
        onDismiss={() => {
          const cb = alert.onClose;
          setAlert((prev) => ({ ...prev, open: false, onClose: undefined }));
          if (cb) cb();
        }}
      />
      </div>

      {/* Future App Update Notification (hidden until a new version is available) */}
      <AppUpdateNotification />

      {/* Auto-Sync Overlay */}
      <OfflineSyncBlockingOverlay />

      {/* A4 Direct Print Sheet */}
      <PrintSheet payload={printPayload} />
    </>
  );
}
