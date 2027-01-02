/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, {
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BedDouble,
  Bell,
  BellRing,
  Bookmark,
  BookOpen,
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
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserCog,
  UserMinus,
  Wrench,
} from 'lucide-react';
import { OfflineSyncBlockingOverlay } from './components/OfflineSyncWidget';
import {
  PrintPreviewModal,
  PrintSheet,
  type PrintPayload,
  type PrintPreviewRequest,
} from './components/PrintSheet';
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
  GoogleLogoIcon,
  HotelIconImg,
  LanguageSwitcherButton,
  OfflineIndicator,
  ProgramIconImg,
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
import {
  getI18nForLang,
  getSavedLanguage,
  translateBackendMessage,
  TRANSLATIONS,
  useI18n,
} from './lib/i18n';
import { triggerSync } from './lib/offlineSyncEngine';
import {
  getPinAttemptMessage,
  getPinAttemptStatus,
  isInvalidPinError,
  recordPinFailure,
  recordPinSuccess,
  resetPinAttemptsForScope,
  usePinAttemptStatus,
} from './lib/pinAttemptLimiter';
import {
  compareFloors,
  compareRoomNumbers,
  computeStoredRoomPricing,
  extractFriendlyErrorMessage,
  formatDateWithWeekday,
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
  const { lang, t, tf, trStatus, trType, trError, isRtl } = useI18n();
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
  const [rememberBrowser, setRememberBrowser] = useState(false);
  const loginAttemptStatus = usePinAttemptStatus('login', loginUser);
  const [googleAuth, setGoogleAuth] = useState<{
    signedIn: boolean;
    email: string;
    authorized: boolean;
  }>({ signedIn: false, email: '', authorized: false });

  // Developer portal
  const [showDevModal, setShowDevModal] = useState(false);

  const shellRootRef = useRef<HTMLDivElement | null>(null);
  const topHeaderRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const headerEl = topHeaderRef.current;
    const rootEl = shellRootRef.current;
    if (!headerEl || !rootEl) return;
    const syncHeaderHeight = () => {
      const h = Math.ceil(headerEl.getBoundingClientRect().height);
      if (h > 0) rootEl.style.setProperty('--dash-header-h', `${h}px`);
    };
    syncHeaderHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(syncHeaderHeight);
    observer.observe(headerEl);
    return () => observer.disconnect();
  }, [view, currentUser]);

  // Dashboard filters & modals
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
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
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  // Welcome Guide visibility is tied strictly to actual hotel setup completion (!pub.isSetup),
  // NOT a persisted localStorage "seen" flag, so reopening before setup finishes shows it again.
  const [setupShowcaseDismissed, setSetupShowcaseDismissed] = useState<boolean>(false);
  useEffect(() => {
    try {
      localStorage.removeItem('rtm_setup_showcase_seen_v1');
    } catch {
      // ignore storage restrictions
    }
  }, []);
  const handleCompleteSetupShowcase = useCallback(() => {
    setSetupShowcaseDismissed(true);
  }, []);
  const [showGuideOverlay, setShowGuideOverlay] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<RoomData | null>(null);
  const [undoItem, setUndoItem] = useState<{ payload: UndoSnapshotPayload; label: string } | null>(
    null
  );

  const [showTransferGuest, setShowTransferGuest] = useState(false);
  const [showTransferRes, setShowTransferRes] = useState(false);
  const [transferGuestInitialRow, setTransferGuestInitialRow] = useState<number | undefined>(undefined);
  const [transferResInitialRow, setTransferResInitialRow] = useState<number | undefined>(undefined);
  const [showGroupCheckout, setShowGroupCheckout] = useState(false);
  const [showHotelMap, setShowHotelMap] = useState(false);
  const [showArchivedGroups, setShowArchivedGroups] = useState(false);
  const [showDailyExpense, setShowDailyExpense] = useState(false);
  const [archiveSyncRev, setArchiveSyncRev] = useState(0);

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

  // Print sheet & unified preview
  const [printPayload, setPrintPayload] = useState<PrintPayload | null>(null);
  const [printPreview, setPrintPreview] = useState<PrintPreviewRequest | null>(null);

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

  const loadBootstrap = useCallback(async (opts?: { afterLogout?: boolean }) => {
    try {
      // Fast-path: restore an existing valid Admin or Employee session directly
      // without fetching the public room catalog (saves up to 200+ Firestore reads).
      if (!opts?.afterLogout) {
        const restored = await authHelpers
          .tryRestoreSession()
          .catch(() => ({ restored: false as const }));
        if (restored.restored && restored.role && restored.name) {
          if (restored.token) setAuthToken(restored.token);
          try {
            const state = await api.getState({
              includeAdminCollections: restored.role === 'ADMIN',
            });
            setSetupShowcaseDismissed(true);
            setGoogleAuth({
              signedIn: true,
              email: restored.email || '',
              authorized: true,
            });
            if (state.isExpired) {
              const curLang = getSavedLanguage();
              const curT = TRANSLATIONS[curLang];
              setExpiredMessage(
                state.message ? translateBackendMessage(state.message, curLang) : curT.expiredDefaultMsg
              );
              setView('expired');
              return;
            }
            setCurrentUser({ role: restored.role, name: restored.name });
            setAppState(state);
            setView(restored.role === 'ADMIN' ? 'admin' : 'dashboard');
            return;
          } catch {
            // Fall through cleanly to public bootstrap if state cannot be restored
          }
        }
      }

      const [pub, gStatus, trustStatus] = await Promise.all([
        api.getPublicState(),
        authHelpers.getCurrentGoogleAuthStatus().catch(() => ({
          signedIn: false,
          uid: '',
          email: '',
          displayName: '',
          authorized: false,
        })),
        authHelpers.getTrustedBrowserStatus().catch(() => ({
          trusted: false,
          hotelId: '',
          email: '',
          deviceId: '',
          accounts: [],
        })),
      ]);
      const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;
      const effectiveGoogleAuth =
        !gStatus.authorized && isOfflineNow && trustStatus.trusted
          ? { signedIn: true, email: trustStatus.email || '', authorized: true }
          : { signedIn: gStatus.signedIn, email: gStatus.email, authorized: gStatus.authorized };
      setGoogleAuth(effectiveGoogleAuth);
      setPublicState(pub);
      if (pub.isExpired) {
        const curLang = getSavedLanguage();
        const curT = TRANSLATIONS[curLang];
        setExpiredMessage(
          pub.message ? translateBackendMessage(pub.message, curLang) : curT.expiredDefaultMsg
        );
        setView('expired');
      } else if (pub.needsAuth && !(isOfflineNow && trustStatus.trusted)) {
        setView('welcome');
      } else if (!pub.isSetup && !(isOfflineNow && trustStatus.trusted)) {
        setSetupShowcaseDismissed(false);
        setView('setup');
      } else {
        setSetupShowcaseDismissed(true);
        setView(opts?.afterLogout || (isOfflineNow && trustStatus.trusted) ? 'login' : 'public');
      }
    } catch {
      const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;
      if (isOfflineNow) {
        const trustStatus = await authHelpers.getTrustedBrowserStatus().catch(() => null);
        if (trustStatus?.trusted) {
          setGoogleAuth({ signedIn: true, email: trustStatus.email || '', authorized: true });
          setSetupShowcaseDismissed(true);
          setView('login');
          return;
        }
      }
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
        if (sp.get('dev') === '83' || window.location.hash === '#dev') {
          setShowDevModal(true);
        }
      } catch {
        // ignore URL parse error
      }
    }
  }, [loadBootstrap, showAlert]);

  const isStaffViewActive = view === 'dashboard' || view === 'admin';
  const activeUserRole = currentUser?.role || null;
  const activeUserName = currentUser?.name || '';

  // Real-time multi-device sync for authenticated dashboard & admin views
  useEffect(() => {
    if (!activeUserRole || !isStaffViewActive) return;
    const unsub = api.subscribeHotelState({
      includeAdminCollections: activeUserRole === 'ADMIN',
      onState: (freshState, meta) => {
        setAppState(freshState);
        setSelectedRoom((prevRoom) =>
          prevRoom
            ? freshState.rooms.find(
                (r) => r.rowIndex === prevRoom.rowIndex || r.number === prevRoom.number
              ) || null
            : null
        );
        if (meta.archiveChanged) {
          setArchiveSyncRev((n) => n + 1);
        }
      },
      onExpired: (msg) => {
        const curLang = getSavedLanguage();
        const curT = TRANSLATIONS[curLang];
        setExpiredMessage(msg ? translateBackendMessage(msg, curLang) : curT.expiredDefaultMsg);
        setView('expired');
      },
      onError: (err) => {
        console.warn('Live hotel state sync error:', err);
      },
    });
    return unsub;
  }, [activeUserRole, activeUserName, isStaffViewActive]);

  // Real-time availability & hotel info sync for public landing view
  useEffect(() => {
    const activePublicHotelId = view === 'public' ? publicState?.hotelId || '' : '';
    if (!activePublicHotelId) return;
    const unsub = api.subscribePublicState({
      hotelId: activePublicHotelId,
      onState: (freshPub) => {
        setPublicState(freshPub);
      },
      onExpired: (msg) => {
        const curLang = getSavedLanguage();
        const curT = TRANSLATIONS[curLang];
        setExpiredMessage(msg ? translateBackendMessage(msg, curLang) : curT.expiredDefaultMsg);
        setView('expired');
      },
      onError: (err) => {
        console.warn('Live public state sync error:', err);
      },
    });
    return unsub;
  }, [view, publicState?.hotelId]);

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
  const activePrintCleanupRef = useRef<(() => void) | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (printTimerRef.current) clearTimeout(printTimerRef.current);
      if (printFallbackRef.current) clearTimeout(printFallbackRef.current);
      if (activePrintCleanupRef.current) activePrintCleanupRef.current();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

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
    if (printTimerRef.current) {
      clearTimeout(printTimerRef.current);
      printTimerRef.current = null;
    }
    if (activePrintCleanupRef.current) {
      activePrintCleanupRef.current();
    }
    if (modeClass) document.body.classList.add(modeClass);
    setPrintPayload(payload);
    const cleanup = () => {
      if (printFallbackRef.current) {
        clearTimeout(printFallbackRef.current);
        printFallbackRef.current = null;
      }
      document.body.classList.remove('printing-hotel-status-a4', 'printing-revenue-table');
      window.removeEventListener('afterprint', cleanup);
      if (activePrintCleanupRef.current === cleanup) {
        activePrintCleanupRef.current = null;
      }
    };
    activePrintCleanupRef.current = cleanup;
    window.addEventListener('afterprint', cleanup);
    printTimerRef.current = setTimeout(() => {
      printTimerRef.current = null;
      window.print();
      printFallbackRef.current = setTimeout(cleanup, 1200);
    }, 150);
  }, []);

  const handleRequestPrint = useCallback(
    (payload: PrintPayload) => {
      setPrintPreview({
        payload,
        defaultAction: 'print',
        whatsappPhone: payload.whatsappPhone,
        fileName: payload.fileName,
        onShareError: () => showAlert(t.error, t.errGenericOp, 'error'),
      });
    },
    [showAlert, t.errGenericOp, t.error]
  );

  const handleRequestExport = useCallback(
    (payload: PrintPayload) => {
      setPrintPreview({
        payload,
        defaultAction: 'export',
        whatsappPhone: payload.whatsappPhone,
        fileName: payload.fileName,
        onShareError: () => showAlert(t.error, t.errGenericOp, 'error'),
      });
    },
    [showAlert, t.errGenericOp, t.error]
  );

  const handleRequestShare = useCallback(
    (payload: PrintPayload, opts?: { fileName?: string; whatsappPhone?: string }) => {
      setPrintPreview({
        payload,
        defaultAction: 'share',
        whatsappPhone: opts?.whatsappPhone ?? payload.whatsappPhone,
        fileName: opts?.fileName ?? payload.fileName,
        onShareError: () => showAlert(t.error, t.errGenericOp, 'error'),
      });
    },
    [showAlert, t.errGenericOp, t.error]
  );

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
      setPublicState((prev) =>
        prev
          ? {
              ...prev,
              isSetup: true,
              needsAuth: false,
              hotelId: finalState.hotelId || prev.hotelId,
              hotelName: finalState.hotelName || prev.hotelName,
            }
          : prev
      );
      setSetupShowcaseDismissed(true);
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
    const liveStatus = getPinAttemptStatus('login', loginUser);
    if (liveStatus.isDisabled) {
      return showAlert(t.loginErrorTitle, getPinAttemptMessage(liveStatus, lang), 'error');
    }
    if (!loginPass.trim()) return showAlert(t.notice, t.loginEnterPassWarn, 'warn');
    setBusy(true);
    try {
      const res = await api.login(loginUser, loginPass, rememberBrowser);
      if (res.expired) {
        setExpiredMessage(res.message ? trError(res.message) : t.expiredDefaultMsg);
        setView('expired');
        return;
      }
      if (res.success && res.token && res.role && res.name) {
        recordPinSuccess('login', loginUser);
        resetPinAttemptsForScope('verify');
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
      if (isInvalidPinError(err)) {
        const nextStatus = recordPinFailure('login', loginUser);
        if (nextStatus.isDisabled) {
          showAlert(t.loginErrorTitle, getPinAttemptMessage(nextStatus, lang), 'error');
          return;
        }
      }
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
    const prevEmployees = appState?.employees?.map((emp) => ({ name: emp.name }));
    try {
      await api.logout();
    } catch {
      // ignore
    }
    resetPinAttemptsForScope('verify');
    clearAuthToken();
    setSelectedRoom(null);
    setShowTransferGuest(false);
    setShowTransferRes(false);
    setShowGroupCheckout(false);
    setShowHotelMap(false);
    setShowArchivedGroups(false);
    setShowDailyExpense(false);
    setShowServiceRequestsModal(false);
    setShowGuideOverlay(false);
    setLoginUser('__ADMIN__');
    setLoginPass('');
    setRememberBrowser(false);
    setCurrentUser(null);
    setAppState(null);
    setUndoItem(null);

    if (publicState && publicState.isSetup && !publicState.needsAuth && !publicState.isExpired) {
      if (prevEmployees) {
        setPublicState((prev) => (prev ? { ...prev, employees: prevEmployees } : prev));
      }
      setView('login');
      return;
    }
    await loadBootstrap({ afterLogout: true });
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
    let available = 0;
    let occupied = 0;
    let reserved = 0;
    let cleaning = 0;
    let maintenance = 0;
    let overdueCount = 0;
    let dueTodayCount = 0;
    for (const r of rooms) {
      const st = String(r.status || 'متاحة').trim();
      if (st === 'مشغولة') occupied++;
      else if (st === 'تحت التنظيف') cleaning++;
      else if (st === 'تحت الصيانة') maintenance++;
      else if (st === 'متاحة') available++;
      if (r.hasBooking) reserved++;
      const due = getRoomDueStatus(r, todayIso);
      if (due === 'overdue') overdueCount++;
      else if (due === 'today') dueTodayCount++;
    }
    return {
      total: rooms.length,
      available,
      occupied,
      reserved,
      cleaning,
      maintenance,
      dueCheckout: overdueCount + dueTodayCount,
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
    const q = deferredSearchQuery.trim().toLowerCase();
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
    }).sort((a, b) => compareRoomNumbers(a.number, b.number) || a.rowIndex - b.rowIndex);
  }, [
    rooms,
    deferredSearchQuery,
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
        .sort(compareRoomNumbers)
        .join('|'),
    [appState?.rooms]
  );

  useEffect(() => {
    if (!activeUserRole || !activeHotelId || !allRoomNumbersKey) return;
    void syncServiceRoomNumbers(activeHotelId, allRoomNumbersKey.split('|'));
  }, [activeUserRole, activeHotelId, allRoomNumbersKey]);

  const tfRef = useRef(tf);
  tfRef.current = tf;

  // Subscribe to live guest service requests when staff is logged in
  useEffect(() => {
    if (!activeUserRole || !activeHotelId || !isStaffViewActive) {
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
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => {
          toastTimerRef.current = null;
          setLiveServiceToast(null);
        }, 8000);
        if (
          typeof window !== 'undefined' &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(
              tfRef.current('gsNewReqToastTitle', { room: freshGuestReq.roomNumber }),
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
    return () => {
      unsub();
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, [activeUserRole, activeHotelId, isStaffViewActive]);

  const { pendingServiceCount, openRequestsByRoom, totalOpenServiceRequests } = useMemo(() => {
    let pending = 0;
    let totalOpen = 0;
    const map: Record<string, number> = {};
    for (const r of serviceRequests) {
      if (r.sender !== 'guest') continue;
      if (r.status === 'pending') pending++;
      if (r.status === 'pending' || r.status === 'in_progress') {
        const key = r.roomNumber.trim().toUpperCase();
        map[key] = (map[key] || 0) + 1;
        totalOpen++;
      }
    }
    return {
      pendingServiceCount: pending,
      openRequestsByRoom: map,
      totalOpenServiceRequests: totalOpen,
    };
  }, [serviceRequests]);

  return (
    <>
      <div
        ref={shellRootRef}
        id="app-shell-root"
        data-sidebar-collapsed={sidebarCollapsed ? '1' : '0'}
        className="flex flex-col min-h-screen"
      >
        {/* Top Banner */}
        <header
          ref={topHeaderRef}
          className={`banner rtm-mobile-header shrink-0 ${
            view === 'dashboard' && appState && currentUser
              ? 'dashboard-l-banner sticky top-0 z-20 !rounded-none !mb-0 !py-3 !shadow-none !border-b-0'
              : 'mb-4'
          }`}
        >
          <div
            className={`${
              view === 'dashboard' && appState && currentUser
                ? 'w-full px-3 sm:px-5 rtm-hdr-inner-dash'
                : currentUser && view === 'admin'
                  ? 'max-w-7xl mx-auto px-3 sm:px-4 rtm-hdr-inner-auth'
                  : 'max-w-7xl mx-auto px-3 sm:px-4'
            } flex justify-between items-center flex-wrap sm:flex-nowrap gap-2 sm:gap-3`}
          >
            <div className="rtm-hdr-brand-group flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <HotelIconImg
                brand={brand}
                alt={activeHotelName}
                className="rtm-hdr-icon w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-cover bg-[#0f172a] border border-white/25 shrink-0"
              />
              <div
                className={`flex flex-col justify-center min-w-0 sm:h-10 ${
                  currentUser && (view === 'dashboard' || view === 'admin')
                    ? 'hidden sm:flex'
                    : ''
                }`}
              >
                <h2 className="mb-0 text-lg sm:text-[18px] sm:leading-[1.15] font-extrabold tracking-tight truncate">
                  {activeHotelName}
                </h2>
                {currentUser && (
                  <div className="hidden sm:inline-flex items-center self-start gap-1.5 rounded-md bg-white/12 border border-white/15 px-2 py-0.5 text-[10px] sm:leading-none font-bold text-sky-100 max-w-full sm:mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                    <span className="truncate">
                      {currentUser.role === 'ADMIN' ? t.loginAdminLabel : currentUser.name}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5 shrink-0 ms-auto">
              <div className="rtm-hdr-actions flex items-center flex-nowrap gap-1 sm:gap-2">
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
                  className="rtm-hdr-btn relative btn bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl text-white w-[32px] h-[32px] min-h-[32px] sm:w-[38px] sm:h-[38px] sm:min-h-[38px] p-0 shrink-0 inline-flex items-center justify-center transition cursor-pointer"
                >
                  {pendingServiceCount > 0 ? (
                    <BellRing className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" />
                  ) : (
                    <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  )}
                  {pendingServiceCount > 0 && (
                    <span className="rtm-hdr-count-badge absolute -top-1 -end-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold inline-flex items-center justify-center border border-white tabular-nums">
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
                  className="rtm-hdr-btn btn bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl text-white w-[32px] h-[32px] min-h-[32px] sm:w-[38px] sm:h-[38px] sm:min-h-[38px] p-0 shrink-0 inline-flex items-center justify-center transition cursor-pointer disabled:opacity-60"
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
                  className="rtm-hdr-btn btn-grad-danger rounded-xl w-[32px] h-[32px] min-h-[32px] p-0 sm:w-auto sm:h-[38px] sm:min-h-[38px] sm:px-3 sm:py-1.5 text-xs shrink-0 inline-flex items-center justify-center gap-1.5"
                  aria-label={t.logoutBtn}
                  title={t.logoutBtn}
                >
                  <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span className="hidden sm:inline">{t.logoutBtn}</span>
                </button>
              )}
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main
          className={`flex-1 ${
            view === 'dashboard' && appState && currentUser
              ? 'flex flex-col'
              : 'pb-6'
          }`}
        >
          {view === 'loading' && (
            <>
              <div className="hidden sm:block max-w-md mx-auto mt-16 p-8 text-center">
                <div className="w-10 h-10 border-4 border-[var(--theme-accent-primary)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className="text-sm font-bold text-[var(--theme-text-muted)]">{t.syncingData}</p>
              </div>
              <div className="sm:hidden fixed inset-0 z-[120] flex items-center justify-center bg-[var(--app-bg)]">
                <img
                  src="/pwa-192x192.png"
                  alt="RTM"
                  width={64}
                  height={64}
                  decoding="async"
                  className="w-16 h-16 rounded-2xl object-contain"
                />
              </div>
            </>
          )}

          {/* Welcome View (First-time launch without hotel param or active Google user) */}
          {view === 'welcome' && (
            <div className="max-w-md mx-auto px-4 pt-8">
              <div className="card-custom p-6 sm:p-8 text-center space-y-4">
                <img
                  src={PROGRAM_ICON_URL}
                  alt={t.defaultBrandTitle}
                  decoding="async"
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
                  className="btn-grad-primary w-full py-3 text-sm font-extrabold min-h-[46px] inline-flex items-center justify-center gap-2.5"
                >
                  <GoogleLogoIcon className="w-5 h-5" />
                  <span>{t.welcomeGoogleBtn}</span>
                </button>
              </div>
            </div>
          )}

          {/* Setup View — Welcome Guide always precedes setup until hotel setup completes */}
          {view === 'setup' &&
            (!publicState?.isSetup && !setupShowcaseDismissed ? (
              <Suspense fallback={null}>
                <HotelSetupShowcase onComplete={handleCompleteSetupShowcase} />
              </Suspense>
            ) : (
            <div className="max-w-xl mx-auto px-4 pt-4">
              <form onSubmit={handleSetupSubmit} className="card-custom p-6 space-y-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-16 hidden sm:block" aria-hidden="true" />
                  <div className="flex-1 text-center">
                    <h4 className="font-extrabold text-xl text-[var(--theme-accent-primary)] mb-1">
                      {t.setupHeader}
                    </h4>
                    <p className="text-[var(--theme-text-muted)] text-xs mb-1">
                      {t.setupSubheader}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSetupShowcaseDismissed(false)}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] hover:border-[var(--theme-border-accent)] text-[11px] font-bold text-[var(--theme-text-muted)] cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {lang === 'en' ? 'Guide' : lang === 'ckb' || lang === 'kmr' ? 'ڕێبەر' : 'الدليل'}
                  </button>
                </div>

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
                      className="btn-grad-secondary px-3 py-1.5 text-xs font-bold inline-flex items-center justify-center gap-2"
                    >
                      <GoogleLogoIcon className="w-4 h-4" />
                      <span>{googleAuth.signedIn ? t.setupChangeAccount : t.setupLinkGoogle}</span>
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
                    className="btn-grad-primary w-full py-2.5 text-sm min-h-[46px] inline-flex items-center justify-center gap-2.5"
                  >
                    <GoogleLogoIcon className="w-5 h-5" />
                    <span>{t.welcomeGoogleBtn}</span>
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
                      className="btn-grad-primary w-full py-2.5 text-sm min-h-[46px] inline-flex items-center justify-center gap-2.5"
                    >
                      <GoogleLogoIcon className="w-5 h-5" />
                      <span>{t.loginSwitchGoogle}</span>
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
                      disabled={loginAttemptStatus.isDisabled}
                      value={loginPass}
                      onChange={(e) => setLoginPass(e.target.value)}
                      placeholder="••••••"
                      className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-55"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-[var(--theme-text-muted)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberBrowser}
                      onChange={(e) => setRememberBrowser(e.target.checked)}
                      className="w-4 h-4 rounded accent-[var(--theme-accent-primary)] cursor-pointer"
                    />
                    <span>{t.loginRememberBrowser}</span>
                  </label>

                  {loginAttemptStatus.isDisabled && (
                    <p className="text-xs font-bold text-rose-600 dark:text-rose-400 text-center mb-0">
                      {getPinAttemptMessage(loginAttemptStatus, lang)}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy || loginAttemptStatus.isDisabled}
                    className="btn-grad-primary w-full py-2.5 text-sm min-h-[46px] disabled:opacity-55"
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
              const itemBase = expanded
                ? 'w-full min-h-[40px] md:min-h-[36px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs font-bold transition cursor-pointer'
                : 'w-9 h-9 mx-auto rounded-xl flex items-center justify-center transition cursor-pointer relative shrink-0';

              const renderStatusItem = (opts: {
                key: StatusFilter;
                label: string;
                count: number;
                icon: React.ReactNode;
                iconColor: string;
                badgeClass?: string;
                tooltip?: string;
                hasAlertDot?: boolean;
              }) => {
                const active = statusFilter === opts.key;
                const fullTitle = opts.tooltip || `${opts.label} (${opts.count})`;
                return (
                  <button
                    type="button"
                    key={opts.key}
                    onClick={() => handleSelectStatusFilter(opts.key)}
                    title={fullTitle}
                    aria-label={fullTitle}
                    className={`${itemBase} ${
                      active
                        ? 'bg-white/25 text-white border border-white/35 shadow-sm'
                        : 'text-white/90 hover:bg-white/15 hover:text-white border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className={`shrink-0 ${active ? 'text-white' : opts.iconColor}`}>
                        {opts.icon}
                      </span>
                      {expanded && <span className="truncate">{opts.label}</span>}
                    </span>
                    {expanded ? (
                      <span
                        className={`shrink-0 text-[11px] font-extrabold tabular-nums px-1.5 py-0.5 rounded-md ${
                          active
                            ? 'bg-white/25 text-white'
                            : opts.badgeClass || 'bg-black/25 text-white'
                        }`}
                      >
                        {opts.count}
                      </span>
                    ) : (
                      opts.hasAlertDot && (
                        <span className="absolute top-1 end-1 w-2 h-2 rounded-full bg-rose-400 ring-1 ring-white/70" />
                      )
                    )}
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
                onClick: () => void;
              }) => (
                <button
                  type="button"
                  key={opts.key}
                  disabled={opts.disabled}
                  onClick={closeDrawerAnd(opts.onClick)}
                  title={opts.title || opts.label}
                  aria-label={opts.label}
                  className={`${itemBase} disabled:opacity-50 ${
                    opts.active
                      ? 'bg-emerald-500/90 text-white border border-emerald-200/40 shadow-sm'
                      : 'text-white/90 hover:bg-white/15 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className={`shrink-0 ${opts.active ? 'text-white' : opts.iconColor}`}>
                      {opts.icon}
                    </span>
                    {expanded && <span className="truncate">{opts.label}</span>}
                  </span>
                </button>
              );

              const dueTooltip =
                stats.dueCheckout > 0
                  ? tf('dashDueLine', { today: stats.dueTodayCount, overdue: stats.overdueCount })
                  : t.dashDueZero;

              return (
                <nav
                  className={`overflow-x-clip ${
                    expanded
                      ? 'px-2 pb-2 space-y-1'
                      : 'px-1.5 pb-2 flex flex-col gap-1'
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

                  {/* Room Status Buttons */}
                  {renderStatusItem({
                    key: 'ALL',
                    label: t.sidebarAllRooms,
                    count: stats.total,
                    icon: <BedDouble className="w-4 h-4" />,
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
                    hasAlertDot: stats.overdueCount > 0,
                  })}

                  <div className="my-1 mx-2 border-t border-white/20 shrink-0" />

                  {/* Action Buttons */}
                  {renderActionItem({
                    key: 'transfer-guest',
                    label: t.dashTransferGuestBtn,
                    icon: <ArrowLeftRight className="w-4 h-4" />,
                    iconColor: 'text-indigo-200',
                    onClick: () => setShowTransferGuest(true),
                  })}
                  {renderActionItem({
                    key: 'transfer-res',
                    label: t.dashTransferResBtn,
                    icon: <Bookmark className="w-4 h-4" />,
                    iconColor: 'text-orange-200',
                    onClick: () => setShowTransferRes(true),
                  })}
                  {renderActionItem({
                    key: 'group-checkout',
                    label: t.dashGroupCheckoutBtn,
                    icon: <UserMinus className="w-4 h-4" />,
                    iconColor: 'text-rose-200',
                    onClick: () => setShowGroupCheckout(true),
                  })}
                  {renderActionItem({
                    key: 'archived-groups',
                    label: t.dashArchivedGroupsBtn,
                    icon: <Archive className="w-4 h-4" />,
                    iconColor: 'text-teal-200',
                    onClick: () => setShowArchivedGroups(true),
                  })}
                  {companyFilter !== 'ALL' &&
                    renderActionItem({
                      key: 'group-report',
                      label: t.dashGroupReportBtn,
                      icon: <Briefcase className="w-4 h-4" />,
                      iconColor: 'text-sky-200',
                      onClick: () => {
                        if (!appState) return;
                        const groupName = companyFilter;
                        const groupRooms = appState.rooms.filter(
                          (r) => String(r.companyName || '').trim() === groupName
                        );
                        let totalGuests = 0;
                        let grandTotalAmount = 0;
                        const nightsArr: number[] = [];
                        const mapped = groupRooms.map((r) => {
                          const p = computeStoredRoomPricing(r);
                          totalGuests += p.guestsCount;
                          grandTotalAmount += p.finalTotal;
                          nightsArr.push(p.nights);
                          return {
                            number: r.number,
                            type: r.type,
                            guestName: r.guestName,
                            guestsCount: p.guestsCount,
                            nights: p.nights,
                            fromDate: r.fromDate,
                            toDate: r.toDate,
                            personPrice: p.personPrice,
                            nightlyRate: p.nightlyRate,
                            roomTotal: p.finalTotal,
                          };
                        });
                        const docI18n = getI18nForLang(lang);
                        const uniq = Array.from(new Set(nightsArr));
                        const docDurationLabel =
                          uniq.length === 1
                            ? `${uniq[0]} ${docI18n.t.daysSuffix}`
                            : docI18n.tf('variedDuration', { list: nightsArr.join(' / ') });
                        const nowMs = Date.now();
                        handleRequestExport({
                          kind: 'group_report',
                          lang,
                          brand,
                          groupName,
                          dateStr: new Date(nowMs).toLocaleDateString(docI18n.dateLocale),
                          dateMs: nowMs,
                          nightsArr,
                          whatsappPhone: brand.hotelPhone,
                          fileName: `group-${groupName}.png`,
                          rooms: mapped,
                          totalGuests,
                          durationLabel: docDurationLabel,
                          grandTotalAmount,
                        });
                      },
                    })}
                  {renderActionItem({
                    key: 'hotel-map',
                    label: t.dashHotelStatusBtn,
                    icon: <MapIcon className="w-4 h-4" />,
                    iconColor: 'text-sky-300',
                    onClick: () => setShowHotelMap(true),
                  })}
                  {renderActionItem({
                    key: 'daily-expenses',
                    label: t.dashDailyExpensesBtn,
                    icon: <Receipt className="w-4 h-4" />,
                    iconColor: 'text-amber-200',
                    onClick: () => setShowDailyExpense(true),
                  })}

                  {/* التعليمات والإرشادات (Independent button — Staff & Admin only) */}
                  {renderActionItem({
                    key: 'guide-booklet',
                    label: t.sidebarGuideBtn,
                    icon: <BookOpen className="w-4 h-4" />,
                    iconColor: 'text-sky-100',
                    onClick: () => setShowGuideOverlay(true),
                  })}
                </nav>
              );
            };

            return (
              <div className="flex-1 w-full flex items-stretch gap-0">
                {/* Unified Collapsible Sidebar: Full viewport height, moves smoothly with the page */}
                <div
                  className={`shrink-0 relative flex flex-col transition-[width] duration-200 ${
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
                    className={`sidebar-theme-bg border-e border-white/20 flex flex-col overflow-visible md:overflow-hidden transition-[width] duration-200 ${
                      sidebarCollapsed
                        ? 'w-full flex-1'
                        : 'absolute inset-y-0 start-0 z-40 w-[256px] max-w-[82vw] shadow-2xl md:static md:w-full md:flex-1 md:max-w-none md:shadow-none'
                    }`}
                  >
                    <div className="sticky top-[var(--dash-header-h,84px)] h-[calc(100dvh-var(--dash-header-h,84px))] md:static md:top-auto md:h-auto md:flex-1 flex flex-col w-full">
                      <div className="shrink-0 box-border flex flex-col border-b border-white/20">
                        {currentUser &&
                          (sidebarCollapsed
                            ? (() => {
                                const fullLabel =
                                  currentUser.role === 'ADMIN' ? t.loginAdminLabel : currentUser.name;
                                const shortLabel =
                                  fullLabel.trim().split(/\s+/)[0] || fullLabel.trim();
                                return (
                                  <div
                                    className="sm:hidden mx-1 mt-1.5 px-0.5 h-9 box-border rounded-lg bg-white/12 border border-white/15 flex flex-col items-center justify-center gap-0.5 shrink-0 min-w-0"
                                    title={fullLabel}
                                    aria-label={fullLabel}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                                    <span className="text-[9px] font-bold text-sky-50 leading-tight text-center truncate max-w-full px-0.5">
                                      {shortLabel}
                                    </span>
                                  </div>
                                );
                              })()
                            : (
                                <div className="sm:hidden mx-2 mt-2 px-2.5 h-9 box-border rounded-xl bg-white/12 border border-white/15 flex items-center gap-2 shrink-0">
                                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                                  <span className="text-xs font-bold text-sky-50 leading-snug truncate min-w-0">
                                    {currentUser.role === 'ADMIN' ? t.loginAdminLabel : currentUser.name}
                                  </span>
                                </div>
                              ))}
                        <div
                          className={`h-[52px] md:h-[64px] shrink-0 box-border flex items-center ${
                            sidebarCollapsed
                              ? 'justify-center px-1 md:px-3'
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
                            className={`h-9 rounded-lg border border-white/25 bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center shrink-0 cursor-pointer transition ${
                              sidebarCollapsed ? 'w-full md:w-9' : 'w-9'
                            }`}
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
                        {currentUser && currentUser.role === 'ADMIN' && (
                          <div className={sidebarCollapsed ? 'px-1 md:px-1.5 pb-1.5 shrink-0' : 'px-2 pb-2 shrink-0'}>
                            <button
                              type="button"
                              onClick={() => setView('admin')}
                              aria-label={t.dashAdminBtn}
                              title={t.dashAdminBtn}
                              className={`bg-white/15 hover:bg-white/25 border border-white/25 text-white shrink-0 transition cursor-pointer rounded-xl inline-flex items-center ${
                                sidebarCollapsed
                                  ? 'w-full md:w-9 h-9 md:mx-auto justify-center flex'
                                  : 'w-full md:w-9 h-9 px-2.5 md:px-0 justify-start md:justify-center gap-2 md:gap-0 text-xs font-bold'
                              }`}
                            >
                              <UserCog className="w-4 h-4 shrink-0" />
                              {!sidebarCollapsed && (
                                <span className="truncate md:hidden">{t.dashAdminBtn}</span>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                      <div
                        className={`${
                          sidebarCollapsed ? 'pt-1.5' : 'pt-2'
                        } flex-1 min-h-0 overflow-y-auto sidebar-scroll-hidden mobile-sidebar-scroll md:flex-none md:overflow-visible`}
                      >
                        {renderSidebarNav(!sidebarCollapsed)}
                      </div>
                      <div
                        className={`mt-auto shrink-0 border-t border-white/20 flex items-center justify-center ${
                          sidebarCollapsed ? 'py-2.5 px-1' : 'py-2.5 px-3 gap-2'
                        }`}
                      >
                        <ProgramIconImg
                          brand={brand}
                          className="program-footer-icon w-[30px] h-[30px] shrink-0"
                        />
                        {!sidebarCollapsed && (
                          <span
                            className="text-[11px] font-mono-nums font-bold text-white/90 truncate"
                            dir="ltr"
                          >
                            {PROGRAM_SUPPORT_PHONE_DISPLAY}
                          </span>
                        )}
                      </div>
                    </div>
                  </aside>
                </div>

                {/* Main Workspace: Scrolls together with the sidebar and page */}
                <div className="flex-1 min-w-0 flex flex-col">
                  {/* Search & Filters Row (hidden on mobile until search icon toggled) */}
                  <div
                    className={`${
                      mobileFiltersOpen ? 'flex' : 'hidden'
                    } md:flex md:h-[64px] shrink-0 box-border flex-col justify-center bg-[var(--app-surface)] border-b border-[var(--theme-border-soft)] px-3 sm:px-5 py-2 md:py-0`}
                  >
                    <div className="grid w-full grid-cols-1 md:grid-cols-12 gap-2 items-center">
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
                  <div className="flex-1 p-2 sm:p-5">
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
                    ? 'bg-slate-200 text-slate-800 border border-slate-300 dark:bg-slate-700/75 dark:text-slate-100 dark:border-slate-500/70'
                    : isClean
                      ? 'bg-sky-100 text-sky-800 border border-sky-300/80 dark:bg-sky-900/60 dark:text-sky-100 dark:border-sky-600/60'
                      : isOcc
                        ? 'bg-rose-100 text-rose-800 border border-rose-300/80 dark:bg-rose-900/60 dark:text-rose-100 dark:border-rose-600/60'
                        : isRes
                          ? 'bg-amber-100 text-amber-900 border border-amber-300/80 dark:bg-amber-900/60 dark:text-amber-100 dark:border-amber-600/60'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-300/80 dark:bg-emerald-900/60 dark:text-emerald-100 dark:border-emerald-600/60';

                  const statusLabel = isMaint
                    ? trStatus('تحت الصيانة')
                    : isClean
                      ? trStatus('تحت التنظيف')
                      : isOcc
                        ? trStatus('مشغولة')
                        : isRes
                          ? trStatus('محجوزة')
                          : trStatus('متاحة');

                  const mobileStatusLabel =
                    lang === 'ar'
                      ? isMaint
                        ? 'صيانة'
                        : isClean
                          ? 'تنظيف'
                          : statusLabel
                      : lang === 'en' && isMaint
                        ? 'Maint.'
                        : statusLabel;

                  const isFloorGrouped = groupByFloor && hasAnyFloorAssigned;
                  const fromDateFull = isOcc ? formatDateWithWeekday(rm.fromDate, lang) || '-' : '';
                  const toDateFull = isOcc ? formatDateWithWeekday(rm.toDate, lang) || '-' : '';
                  const bookingFromFull = isRes
                    ? formatDateWithWeekday(rm.bookingFrom, lang) || '-'
                    : '';
                  const fromDateShort = fromDateFull.replace(/(\d{2}\/\d{2})\/\d{4}/, '$1');
                  const toDateShort = toDateFull.replace(/(\d{2}\/\d{2})\/\d{4}/, '$1');
                  const bookingFromShort = bookingFromFull.replace(/(\d{2}\/\d{2})\/\d{4}/, '$1');
                  const mobileRemainingLabel = t.dashRemainingPrefix.replace(/[:：]\s*$/, '');
                  const roomTypeLabel = trType(rm.type);
                  const isLongRoomType =
                    rm.type === 'غرفة وصالة' ||
                    rm.type === 'غرفتين وصالة' ||
                    roomTypeLabel.length >= 9;
                  const roomOpenRequests =
                    openRequestsByRoom[rm.number.trim().toUpperCase()] || 0;

                  return (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => setSelectedRoom(rm)}
                      className={`room-card ${cardVariant} p-2.5 sm:p-4 min-h-0 text-start flex flex-col items-stretch justify-between gap-1.5 sm:gap-2 min-w-0`}
                    >
                      <div className="w-full min-w-0">
                        <div className="flex flex-row justify-between items-center gap-1 sm:gap-2 mb-1 sm:mb-1.5 min-w-0">
                          <h5 className="text-sm sm:text-lg font-extrabold mb-0 tabular-nums leading-tight truncate">
                            <span className="hidden sm:inline">{t.publicRoomUnit} </span>
                            {rm.number}
                          </h5>
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-0.5 rounded-lg text-[10px] sm:text-[11px] font-extrabold leading-tight max-w-full whitespace-nowrap shrink-0 ${badgeCls}`}
                          >
                            {isClean && (
                              <Sparkles className="hidden sm:inline-block w-3 h-3 shrink-0" />
                            )}
                            {isMaint && (
                              <Wrench className="hidden sm:inline-block w-3 h-3 shrink-0" />
                            )}
                            <span className="sm:hidden truncate">{mobileStatusLabel}</span>
                            <span className="hidden sm:inline truncate">{statusLabel}</span>
                          </span>
                        </div>

                        <div>
                        <div
                          className={`text-[11px] sm:text-xs font-semibold text-[var(--theme-text-muted)] mb-1.5 sm:mb-2 flex items-center gap-y-0.5 leading-snug ${
                            isLongRoomType
                              ? 'flex-nowrap sm:flex-wrap gap-x-[3px] sm:gap-x-1.5 min-w-0'
                              : 'flex-wrap gap-x-1 sm:gap-x-1.5'
                          }`}
                        >
                          <span
                            className={`inline-flex sm:hidden items-center whitespace-nowrap ${
                              isLongRoomType ? 'gap-[3px] min-w-0' : 'gap-1'
                            }`}
                          >
                            <span
                              className={
                                isLongRoomType
                                  ? 'text-[clamp(7.5px,2.35vw,10px)] tracking-[-0.025em] whitespace-nowrap'
                                  : undefined
                              }
                            >
                              {roomTypeLabel}
                            </span>
                            <span className={isLongRoomType ? 'text-[9px] opacity-65 shrink-0' : undefined}>
                              •
                            </span>
                            <span className="inline-flex items-center gap-0.5 tabular-nums shrink-0">
                              <BedDouble className="w-3 h-3 shrink-0" />
                              {rm.beds}
                            </span>
                          </span>
                          <span className="hidden sm:inline-flex items-center gap-1.5">
                            <span>{roomTypeLabel}</span>
                            <span>•</span>
                            <span
                              className="inline-flex items-center gap-1 tabular-nums"
                              title={tf('publicBedsCountLabel', { beds: rm.beds })}
                              aria-label={tf('publicBedsCountLabel', { beds: rm.beds })}
                            >
                              <BedDouble className="w-3.5 h-3.5 shrink-0" />
                              <span>{rm.beds}</span>
                            </span>
                          </span>
                          {cleanFloor && (
                            <>
                              {!isFloorGrouped && (
                                <span
                                  className={`inline-flex sm:hidden items-center gap-0.5 text-[10px] font-bold text-[var(--theme-text-muted)] tabular-nums shrink-0 ${
                                    isLongRoomType ? 'whitespace-nowrap' : ''
                                  }`}
                                  title={formatFloorLabel(cleanFloor, floorLabels)}
                                >
                                  <span
                                    className={`opacity-60 ${isLongRoomType ? 'text-[9px]' : 'me-0.5'}`}
                                  >
                                    •
                                  </span>
                                  <Layers className="w-2.5 h-2.5 shrink-0 opacity-75" />
                                  <span>{cleanFloor}</span>
                                </span>
                              )}
                              <span
                                className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[10px] font-bold text-[var(--theme-text-main)] tabular-nums"
                                title={formatFloorLabel(cleanFloor, floorLabels)}
                                aria-label={formatFloorLabel(cleanFloor, floorLabels)}
                              >
                                <Layers className="w-3 h-3 shrink-0 opacity-75" />
                                <span>{cleanFloor}</span>
                              </span>
                            </>
                          )}
                        </div>

                        {isOcc && (
                          <div className="space-y-1 text-[11px] sm:text-xs border-t border-black/10 dark:border-white/10 pt-1.5 sm:pt-2 min-w-0">
                            <div className="font-extrabold truncate">
                              <span className="hidden sm:inline">{t.dashGuestPrefix} </span>
                              {rm.guestName || t.dashResidentFallback}
                            </div>
                            {rm.companyName && (
                              <div className="group-badge-pill">
                                <Briefcase className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                                <span className="truncate">{rm.companyName}</span>
                              </div>
                            )}
                            <div className="text-[10px] sm:text-xs leading-snug text-[var(--theme-text-muted)] tabular-nums">
                              <span className="sm:hidden">
                                {fromDateShort}{' '}
                                {isRtl ? '←' : '→'}{' '}
                                {toDateShort} (
                                {rm.nights || 0} {t.nightSingle})
                              </span>
                              <span className="hidden sm:inline">
                                {fromDateFull}{' '}
                                {isRtl ? '←' : '→'}{' '}
                                {toDateFull} (
                                {rm.nights || 0} {t.nightSingle})
                              </span>
                            </div>
                            {dueSt && (
                              <div
                                className={`due-checkout-pill ${
                                  dueSt === 'overdue' ? 'is-overdue' : 'is-today'
                                }`}
                              >
                                <Clock className="w-3 h-3 shrink-0" />
                                <span className="truncate">
                                  {dueSt === 'overdue' ? t.dashDueOverdue : t.dashDueToday}
                                </span>
                              </div>
                            )}
                            {!rm.companyName && pricing.remainingAmount > 0 && (
                              <div className="text-[10px] sm:text-xs leading-snug font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                                <span className="sm:hidden">
                                  {mobileRemainingLabel} {pricing.remainingAmount.toLocaleString()}
                                </span>
                                <span className="hidden sm:inline">
                                  {t.dashRemainingPrefix} {pricing.remainingAmount.toLocaleString()}{' '}
                                  {t.currencyIqd}
                                </span>
                              </div>
                            )}
                            {roomOpenRequests > 0 && (
                              <div className="inline-flex items-center gap-1 mt-1 px-1.5 sm:px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] sm:text-[11px] font-extrabold tabular-nums max-w-full">
                                <BellRing className="w-3 h-3 shrink-0" />
                                <span className="truncate">
                                  {tf('gsRoomBadgeShort', {
                                    count: roomOpenRequests,
                                  })}
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {!isOcc && !isMaint && !isClean && !isRes && (
                          <div className="hidden sm:block text-[11px] text-[var(--theme-text-muted)] font-semibold pt-1 leading-snug">
                            {t.dashManageStayHint}
                          </div>
                        )}

                        {isClean && (
                          <div className="hidden sm:block text-[11px] text-sky-700 dark:text-sky-300 font-semibold pt-1 leading-snug">
                            {t.dashWaitingCleanHint}
                          </div>
                        )}

                        {isRes && (
                          <>
                            <div className="sm:hidden">
                              <div className="booking-alert-pill">
                                <span className="flex items-center gap-1 w-full min-w-0">
                                  <Bookmark className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{rm.bookingCustomer || '-'}</span>
                                </span>
                                <span className="tabular-nums opacity-90 ps-4">
                                  {bookingFromShort}
                                </span>
                              </div>
                            </div>
                            <div className="hidden sm:block">
                              <div className="booking-alert-pill">
                                <Bookmark className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                  {t.dashBookingPill} {rm.bookingCustomer || '-'} (
                                  {bookingFromFull})
                                </span>
                              </div>
                            </div>
                          </>
                        )}
                        </div>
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
                                className={`border-t border-[var(--theme-border-soft)] p-2 sm:p-3.5 grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3.5 ${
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
                    className={`grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3.5 ${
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
                onPrint={handleRequestPrint}
                onExport={handleRequestExport}
                onShare={handleRequestShare}
                showAlert={showAlert}
                openServiceRequestsCount={totalOpenServiceRequests}
                syncRevision={archiveSyncRev}
              />
            </Suspense>
          )}
        </main>

        {/* System Footer (C2 Icon 30px + 009647701608277) — rendered inside sidebar on dashboard */}
        {!(view === 'dashboard' && appState && currentUser) && (
          <SystemFooter brand={brand} />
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
          onPrint={handleRequestPrint}
          onDirectPrint={handleTriggerPrint}
          onShare={handleRequestShare}
          showAlert={showAlert}
          hotelId={activeHotelId}
          openServiceRequestsCount={
            openRequestsByRoom[selectedRoom.number.trim().toUpperCase()] || 0
          }
          onOpenServiceRequests={(rmNum) => {
            setServiceRoomFilter(rmNum);
            setShowServiceRequestsModal(true);
          }}
          onOpenTransferGuest={(srcRowIndex) => {
            setSelectedRoom(null);
            setTransferGuestInitialRow(srcRowIndex);
            setShowTransferGuest(true);
          }}
          onOpenTransferReservation={(srcRowIndex) => {
            setSelectedRoom(null);
            setTransferResInitialRow(srcRowIndex);
            setShowTransferRes(true);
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
            initialSrcRow={transferGuestInitialRow}
            onClose={() => {
              setShowTransferGuest(false);
              setTransferGuestInitialRow(undefined);
            }}
            onCaptureUndo={(payload, label) => setUndoItem({ payload, label })}
            onStateUpdated={handleStateUpdated}
            showAlert={showAlert}
          />
          <TransferReservationModal
            open={showTransferRes}
            rooms={appState.rooms}
            initialSrcRow={transferResInitialRow}
            onClose={() => {
              setShowTransferRes(false);
              setTransferResInitialRow(undefined);
            }}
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
            onPrint={handleRequestPrint}
            onExport={handleRequestExport}
            onShare={handleRequestShare}
          />
          <ArchivedGroupsModal
            open={showArchivedGroups}
            brand={brand}
            onClose={() => setShowArchivedGroups(false)}
            onPrint={handleRequestPrint}
            onShare={handleRequestShare}
            showAlert={showAlert}
            syncRevision={archiveSyncRev}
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
            onPrint={handleRequestPrint}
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

      {/* Persistent On-Demand Welcome Guide Overlay (starts from Slide 1, never alters setup or auth) */}
      {showGuideOverlay && (
        <div
          className="fixed inset-0 z-[90] overflow-y-auto bg-[var(--theme-bg-mid)]/96 backdrop-blur-sm py-3 sm:py-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuideOverlay(false)}
        >
          <div className="min-h-full flex items-start sm:items-center justify-center">
            <div className="w-full" onClick={(e) => e.stopPropagation()}>
              <Suspense fallback={null}>
                <HotelSetupShowcase
                  mode="overlay"
                  onComplete={() => setShowGuideOverlay(false)}
                />
              </Suspense>
            </div>
          </div>
        </div>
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

      {/* Unified Print & Share Preview Modal */}
      <PrintPreviewModal
        request={printPreview}
        onClose={() => setPrintPreview(null)}
        onConfirmPrint={(resolved) => {
          setPrintPreview(null);
          handleTriggerPrint(resolved);
        }}
      />

      {/* A4 Direct Print Sheet */}
      <PrintSheet payload={printPayload} />
    </>
  );
}
