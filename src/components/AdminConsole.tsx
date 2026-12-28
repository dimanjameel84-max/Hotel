import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Calculator,
  Check,
  Compass,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Layers,
  LayoutGrid,
  Link2,
  MapPin,
  Phone,
  Printer,
  QrCode,
  Receipt,
  RotateCcw,
  ScrollText,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  Wand2,
  X,
} from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
import {
  captureElementToPngAndShare,
  compareFloors,
  fileToBase64,
  FLOOR_PRESETS,
  formatFloorLabel,
  generateQrPngDataUrl,
  getEffectiveLogoSrc,
  getLocalTodayIso,
  getRoomDueStatus,
  isSafeHttpUrl,
  normalizeBedsFormula,
  normalizeFloorValue,
  normalizeMapUrl,
  PROGRAM_ICON_URL,
  SoundFX,
} from '../lib/utils';
import type {
  AppStateResponse,
  CheckoutReportResponse,
  ColorTheme,
  EmployeeAccessRole,
  HotelBrandInfo,
  HrEntryKind,
  RoomData,
  RoomType,
  VoucherRecord,
} from '../types';
import { AdminFirebaseDataModal } from './AdminFirebaseDataModal';
import { ExpensesModal } from './ExpensesModal';
import {
  CHART_PALETTE,
  ProfitBridgeChart,
  VerticalColumnChart,
} from './FinancialCharts';
import { type PrintPayload, UnifiedPrintHeader } from './PrintSheet';
import {
  DocumentLangSelector,
  HotelIconImg,
  HotelLogo,
} from './ShellComponents';
import { StaffHrModal } from './StaffHrModal';
import { VouchersModal } from './VouchersModal';

interface Props {
  appState: AppStateResponse;
  theme: ColorTheme;
  onThemeChange: (t: ColorTheme) => void;
  onStateUpdated: (next: AppStateResponse) => void;
  onGoToDashboard: () => void;
  onPrint: (payload: PrintPayload) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
  openServiceRequestsCount?: number;
}

const ROOM_TYPES: RoomType[] = [
  'مفردة',
  'مزدوجة',
  'ثلاثية',
  'رباعية',
  'غرفة وصالة',
  'غرفتين وصالة',
  'VIP',
];

const PAYMENT_KEYS = ['نقدي', 'FIB', 'Zaincash', 'Fastpay', 'Qcard', 'كروب / شركة'];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function firstDayOfMonthIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export const AdminConsole: React.FC<Props> = ({
  appState,
  onStateUpdated,
  onGoToDashboard,
  onPrint,
  showAlert,
  openServiceRequestsCount = 0,
}) => {
  const { t, tf, lang, isRtl, trStatus, trType, trError } = useI18n();
  const [docLang, setDocLang] = useState<AppLanguage>(lang);
  const [busy, setBusy] = useState(false);
  const [showFirebaseData, setShowFirebaseData] = useState(false);
  const [showHotelLinkCard, setShowHotelLinkCard] = useState(false);
  const [showActivationCard, setShowActivationCard] = useState(false);

  useEffect(() => {
    setDocLang(lang);
  }, [lang]);

  const docI18n = getI18nForLang(docLang);

  // Employees & Admin credentials
  const [empName, setEmpName] = useState('');
  const [empPass, setEmpPass] = useState('');
  const [editEmp, setEditEmp] = useState<{
    idx: number;
    originalName: string;
    name: string;
    pass: string;
    salary: string;
    accessRole: EmployeeAccessRole;
  } | null>(null);
  const [deleteEmpTarget, setDeleteEmpTarget] = useState<{ idx: number; name: string } | null>(
    null
  );
  const [currAdminPass, setCurrAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');

  // Dedicated Financial Hub Modals
  const [showExpensesModal, setShowExpensesModal] = useState(false);
  const [showVouchersModal, setShowVouchersModal] = useState(false);
  const [showHrModal, setShowHrModal] = useState(false);
  const [hrInitialEmpName, setHrInitialEmpName] = useState<string | undefined>(undefined);
  const [hubFromDate, setHubFromDate] = useState(firstDayOfMonthIso());
  const [hubToDate, setHubToDate] = useState(todayIso());
  const [liveHubReport, setLiveHubReport] = useState<CheckoutReportResponse | null>(null);

  // Dedicated Revenues (+ Employee Profits toggle) & Smart Net Profit Modals
  const [activeReportModal, setActiveReportModal] = useState<null | 'revenues' | 'net_profit'>(
    null
  );
  const [revSubTab, setRevSubTab] = useState<'revenue' | 'employees'>('revenue');
  const [repFrom, setRepFrom] = useState(firstDayOfMonthIso());
  const [repTo, setRepTo] = useState(todayIso());
  const [reportData, setReportData] = useState<CheckoutReportResponse | null>(null);
  const [taxPercentInput, setTaxPercentInput] = useState(String(Number(appState.taxPercent || 0)));
  const reportCaptureRef = useRef<HTMLDivElement>(null);
  const employeeReportCaptureRef = useRef<HTMLDivElement>(null);
  const netProfitCaptureRef = useRef<HTMLDivElement>(null);

  // Rooms
  const [roomNumber, setRoomNumber] = useState('');
  const [roomFloor, setRoomFloor] = useState('');
  const [roomType, setRoomType] = useState<RoomType>('مفردة');
  const [roomBeds, setRoomBeds] = useState('1');
  const [roomStatusFilter, setRoomStatusFilter] = useState<
    'ALL' | 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'MAINTENANCE' | 'DUE_CHECKOUT'
  >('ALL');
  const [showBulkFloorModal, setShowBulkFloorModal] = useState(false);
  const [bulkFloor, setBulkFloor] = useState('1');
  const [bulkPrefix, setBulkPrefix] = useState('');
  const [bulkStart, setBulkStart] = useState('101');
  const [bulkEnd, setBulkEnd] = useState('110');
  const [bulkType, setBulkType] = useState<RoomType>('مفردة');
  const [bulkBeds, setBulkBeds] = useState('1');
  const [editRoom, setEditRoom] = useState<{
    rowIndex: number;
    number: string;
    floor: string;
    type: RoomType;
    beds: string;
    status: string;
    isMaintenance: boolean;
    images: string[];
  } | null>(null);
  const [deleteRoomTarget, setDeleteRoomTarget] = useState<RoomData | null>(null);

  const floorLabels = useMemo(
    () => ({
      ground: t.adminFloorGround,
      mezzanine: t.adminFloorMezzanine,
      floorPrefix: t.adminFloorPrefix,
      unassigned: t.adminFloorUnassigned,
    }),
    [t.adminFloorGround, t.adminFloorMezzanine, t.adminFloorPrefix, t.adminFloorUnassigned]
  );

  // Media & Showcase inputs
  const logoFileRef = useRef<HTMLInputElement>(null);
  const carouselFileRef = useRef<HTMLInputElement>(null);
  const roomPhotosFileRef = useRef<HTMLInputElement>(null);

  const [newCarouselText, setNewCarouselText] = useState('');
  const [editableTexts, setEditableTexts] = useState<string[]>(appState.carouselTexts || []);
  const [mediaRoomRowIndex, setMediaRoomRowIndex] = useState<number>(
    appState.rooms[0]?.rowIndex || 0
  );

  // Contact & Location
  const [hotelName, setHotelName] = useState(appState.hotelName || '');
  const [hotelPhone, setHotelPhone] = useState(appState.hotelPhone || '');
  const [hotelPhone1, setHotelPhone1] = useState(
    appState.hotelPhone1 || appState.hotelPhone || ''
  );
  const [hotelPhone2, setHotelPhone2] = useState(appState.hotelPhone2 || '');
  const [hotelPhone3, setHotelPhone3] = useState(appState.hotelPhone3 || '');
  const [hotelAddress, setHotelAddress] = useState(appState.hotelAddress || '');
  const [hotelEmail, setHotelEmail] = useState(appState.hotelEmail || '');
  const [hotelMapUrl, setHotelMapUrl] = useState(appState.hotelMapUrl || '');

  useEffect(() => {
    setHotelName(appState.hotelName || '');
    setHotelPhone(appState.hotelPhone || '');
    setHotelPhone1(appState.hotelPhone1 || appState.hotelPhone || '');
    setHotelPhone2(appState.hotelPhone2 || '');
    setHotelPhone3(appState.hotelPhone3 || '');
    setHotelAddress(appState.hotelAddress || '');
    setHotelEmail(appState.hotelEmail || '');
    setHotelMapUrl(appState.hotelMapUrl || '');
    setEditableTexts(appState.carouselTexts || []);
    if (!mediaRoomRowIndex && appState.rooms.length > 0) {
      setMediaRoomRowIndex(appState.rooms[0].rowIndex);
    }
  }, [appState, mediaRoomRowIndex]);

  const brand: HotelBrandInfo = useMemo(
    () => ({
      hotelName: appState.hotelName,
      hotelPhone: appState.hotelPhone,
      hotelPhone1: appState.hotelPhone1,
      hotelPhone2: appState.hotelPhone2,
      hotelPhone3: appState.hotelPhone3,
      hotelPhones: appState.hotelPhones,
      hotelAddress: appState.hotelAddress,
      hotelEmail: appState.hotelEmail,
      hotelMapUrl: appState.hotelMapUrl,
      hotelLogo: appState.hotelLogo,
      appIcon: PROGRAM_ICON_URL,
      hotelBarcode: appState.hotelBarcode,
      hotelLocationQr: appState.hotelLocationQr,
      appWebUrl: appState.appWebUrl,
    }),
    [appState]
  );

  const normalizedMapPreviewUrl = useMemo(() => normalizeMapUrl(hotelMapUrl), [hotelMapUrl]);
  const liveLocationQrPreview = useMemo(() => {
    if (!normalizedMapPreviewUrl) return '';
    return generateQrPngDataUrl(normalizedMapPreviewUrl, 240, {
      icon: 'location',
    });
  }, [normalizedMapPreviewUrl]);

  useEffect(() => {
    setTaxPercentInput(String(Number(appState.taxPercent || 0)));
  }, [appState.taxPercent]);

  useEffect(() => {
    let active = true;
    const fromArg = hubFromDate || '2000-01-01';
    const toArg = hubToDate || '2099-12-31';
    void api
      .getCheckoutReportByRoom(fromArg, toArg)
      .then((res) => {
        if (active) setLiveHubReport(res);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [hubFromDate, hubToDate]);

  const filteredExpenses = useMemo(() => {
    const all = appState.expenses || [];
    return all.filter((e) => {
      if (hubFromDate && e.expenseDate < hubFromDate) return false;
      if (hubToDate && e.expenseDate > hubToDate) return false;
      return true;
    });
  }, [appState.expenses, hubFromDate, hubToDate]);

  const liveComparison = useMemo(() => {
    const grossRevenue = Number(liveHubReport?.grandTotalAmount || 0);
    const totalExpenses = filteredExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const totalSalaries = (appState.employees || []).reduce(
      (sum, emp) => sum + Number(emp.salary || 0),
      0
    );
    const totalAdvances = (appState.hrEntries || []).reduce((sum, entry) => {
      if (entry.kind !== 'advance') return sum;
      if (hubFromDate && entry.entryDate < hubFromDate) return sum;
      if (hubToDate && entry.entryDate > hubToDate) return sum;
      return sum + Number(entry.amount || 0);
    }, 0);
    const totalDeductions = totalExpenses + totalSalaries + totalAdvances;
    const profitBeforeTax = grossRevenue - totalDeductions;
    const taxRate = Number(appState.taxPercent || 0);
    const taxAmount = profitBeforeTax > 0 ? Math.round((profitBeforeTax * taxRate) / 100) : 0;
    const netProfit = profitBeforeTax - taxAmount;
    const maxScale = Math.max(grossRevenue, totalDeductions + taxAmount, 1);
    return {
      grossRevenue,
      totalExpenses,
      totalSalaries,
      totalAdvances,
      totalDeductions,
      profitBeforeTax,
      taxRate,
      taxAmount,
      netProfit,
      maxScale,
    };
  }, [
    liveHubReport,
    filteredExpenses,
    hubFromDate,
    hubToDate,
    appState.employees,
    appState.hrEntries,
    appState.taxPercent,
  ]);

  const empAdvancesMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of appState.hrEntries || []) {
      if (entry.kind === 'advance') {
        const cur = map.get(entry.employeeName) || 0;
        map.set(entry.employeeName, cur + Math.round(Number(entry.amount || 0)));
      }
    }
    return map;
  }, [appState.hrEntries]);

  /* ==================== Staff Handlers ==================== */
  const handleAddEmployee = async () => {
    const trimmedName = empName.trim();
    if (!trimmedName || !empPass.trim()) {
      return showAlert(t.notice, t.adminWarnEmpFields, 'warn');
    }
    setBusy(true);
    try {
      const next = await api.addEmployee(trimmedName, empPass.trim());
      SoundFX.playOperation();
      setEmpName('');
      setEmpPass('');
      onStateUpdated(next);
      showAlert(t.added, t.adminEmpAddedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEmployeeSalary = async (
    empIdOrName: string,
    employeeName: string,
    salary: number
  ) => {
    setBusy(true);
    try {
      const next = await api.updateEmployeeSalary(empIdOrName, salary);
      SoundFX.playOperation();
      onStateUpdated(next);
      if (activeReportModal && repFrom && repTo) {
        const refreshed = await api.getCheckoutReportByRoom(repFrom, repTo);
        setReportData(refreshed);
      }
      showAlert(t.saved, tf('hrSalarySavedMsg', { name: employeeName }), 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddHrEntry = async (payload: {
    employeeName: string;
    kind: HrEntryKind;
    amount: number;
    leaveDays: number;
    fromDate: string;
    toDate: string;
    entryDate: string;
    note: string;
  }): Promise<boolean> => {
    setBusy(true);
    try {
      const next = await api.addHrEntry(payload);
      SoundFX.playOperation();
      onStateUpdated(next);
      if (activeReportModal && repFrom && repTo) {
        const refreshed = await api.getCheckoutReportByRoom(repFrom, repTo);
        setReportData(refreshed);
      }
      showAlert(
        t.saved,
        payload.kind === 'advance' ? t.hrAdvanceSavedMsg : t.hrLeaveSavedMsg,
        'success'
      );
      return true;
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteHrEntry = async (entryId: string) => {
    setBusy(true);
    try {
      const next = await api.deleteHrEntry(entryId);
      SoundFX.playOperation();
      onStateUpdated(next);
      if (activeReportModal && repFrom && repTo) {
        const refreshed = await api.getCheckoutReportByRoom(repFrom, repTo);
        setReportData(refreshed);
      }
      showAlert(t.deleted, t.hrEntryDeletedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== Expenses & Tax Handlers ==================== */
  const handleAddExpense = async (payload: {
    category: string;
    amount: number;
    expenseDate: string;
    note: string;
  }): Promise<boolean> => {
    setBusy(true);
    try {
      const next = await api.addExpense({
        category: payload.category.trim(),
        amount: Math.round(Number(payload.amount || 0)),
        expenseDate: payload.expenseDate || todayIso(),
        note: payload.note.trim(),
      });
      SoundFX.playOperation();
      onStateUpdated(next);
      if (activeReportModal && repFrom && repTo) {
        const refreshed = await api.getCheckoutReportByRoom(repFrom, repTo);
        setReportData(refreshed);
      }
      showAlert(t.added, t.expAddedMsg, 'success');
      return true;
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateExpense = async (
    expenseId: string,
    payload: {
      category: string;
      amount: number;
      expenseDate: string;
      note: string;
    }
  ): Promise<boolean> => {
    setBusy(true);
    try {
      const next = await api.updateExpense(expenseId, {
        category: payload.category.trim(),
        amount: Math.round(Number(payload.amount || 0)),
        expenseDate: payload.expenseDate || todayIso(),
        note: payload.note.trim(),
      });
      SoundFX.playOperation();
      onStateUpdated(next);
      if (activeReportModal && repFrom && repTo) {
        const refreshed = await api.getCheckoutReportByRoom(repFrom, repTo);
        setReportData(refreshed);
      }
      showAlert(t.updated, t.expEditedMsg, 'success');
      return true;
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    setBusy(true);
    try {
      const next = await api.deleteExpense(expenseId);
      SoundFX.playOperation();
      onStateUpdated(next);
      if (activeReportModal && repFrom && repTo) {
        const refreshed = await api.getCheckoutReportByRoom(repFrom, repTo);
        setReportData(refreshed);
      }
      showAlert(t.deleted, t.expDeletedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTaxPercent = async () => {
    const parsed = Number(taxPercentInput || 0);
    const cleanTax = Number.isFinite(parsed)
      ? Math.min(100, Math.max(0, Math.round(parsed * 100) / 100))
      : 0;
    setBusy(true);
    try {
      const next = await api.updateTaxPercent(cleanTax);
      SoundFX.playOperation();
      onStateUpdated(next);
      setTaxPercentInput(String(cleanTax));
      if (activeReportModal && repFrom && repTo) {
        const refreshed = await api.getCheckoutReportByRoom(repFrom, repTo);
        setReportData(refreshed);
      }
      showAlert(t.saved, tf('taxSavedMsg', { rate: cleanTax }), 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddVoucher = async (payload: {
    partyName: string;
    category: string;
    amount: number;
    voucherDate: string;
    note: string;
    includeInExpenses: boolean;
  }): Promise<VoucherRecord | null> => {
    setBusy(true);
    try {
      const res = await api.addVoucher({
        partyName: payload.partyName.trim(),
        category: payload.category.trim(),
        amount: Math.round(Number(payload.amount || 0)),
        voucherDate: payload.voucherDate || todayIso(),
        note: payload.note.trim(),
        includeInExpenses: payload.includeInExpenses,
      });
      SoundFX.playOperation();
      onStateUpdated(res.state);
      if (activeReportModal && repFrom && repTo) {
        const refreshed = await api.getCheckoutReportByRoom(repFrom, repTo);
        setReportData(refreshed);
      }
      showAlert(t.saved, t.vchSavedMsg, 'success');
      return res.voucher;
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteVoucher = async (voucherId: string, linkedExpenseId?: string) => {
    setBusy(true);
    try {
      const next = await api.deleteVoucher(voucherId, linkedExpenseId);
      SoundFX.playOperation();
      onStateUpdated(next);
      if (activeReportModal && repFrom && repTo) {
        const refreshed = await api.getCheckoutReportByRoom(repFrom, repTo);
        setReportData(refreshed);
      }
      showAlert(t.deleted, t.vchDeletedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editEmp || !editEmp.name.trim()) {
      return showAlert(t.notice, t.adminWarnEmpName, 'warn');
    }
    const rawSalary = Number(editEmp.salary || 0);
    const cleanSalary = Number.isFinite(rawSalary) ? Math.max(0, Math.round(rawSalary)) : 0;
    setBusy(true);
    try {
      const next = await api.updateEmployee(
        editEmp.idx,
        editEmp.originalName,
        editEmp.name.trim(),
        editEmp.pass.trim(),
        cleanSalary,
        editEmp.accessRole
      );
      SoundFX.playOperation();
      setEditEmp(null);
      onStateUpdated(next);
      if (activeReportModal && repFrom && repTo) {
        const refreshed = await api.getCheckoutReportByRoom(repFrom, repTo);
        setReportData(refreshed);
      }
      showAlert(t.updated, t.adminEmpUpdatedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteEmployee = async () => {
    if (!deleteEmpTarget) return;
    setBusy(true);
    try {
      const next = await api.deleteEmployee(deleteEmpTarget.idx, deleteEmpTarget.name);
      SoundFX.playOperation();
      setDeleteEmpTarget(null);
      onStateUpdated(next);
      showAlert(t.deleted, t.adminEmpDeletedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeAdminPass = async () => {
    if (!currAdminPass.trim() || !newAdminPass.trim()) {
      return showAlert(t.notice, t.adminWarnAdminPasses, 'warn');
    }
    setBusy(true);
    try {
      const res = await api.updateAdminCredentials(currAdminPass.trim(), newAdminPass.trim());
      if (res.token) setAuthToken(res.token);
      setCurrAdminPass('');
      setNewAdminPass('');
      SoundFX.playOperation();
      showAlert(
        t.updated,
        res.message ? trError(res.message) : t.adminPassUpdatedMsg,
        'success'
      );
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== Room Handlers ==================== */
  const handleAddRoom = async () => {
    const cleanFloor = normalizeFloorValue(roomFloor);
    if (!cleanFloor) return showAlert(t.notice, t.adminWarnFloorRequired, 'warn');
    if (!roomNumber.trim()) return showAlert(t.notice, t.adminWarnRoomNum, 'warn');
    setBusy(true);
    try {
      const next = await api.addRoom(
        roomNumber.trim().toUpperCase(),
        roomType,
        normalizeBedsFormula(roomBeds, '1'),
        [],
        cleanFloor
      );
      SoundFX.playOperation();
      setRoomNumber('');
      setRoomFloor('');
      setRoomBeds('1');
      onStateUpdated(next);
      showAlert(t.added, t.adminRoomAddedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkAddFloorRooms = async (e: React.FormEvent) => {
    e.preventDefault();
    const startNum = parseInt(bulkStart, 10);
    const endNum = parseInt(bulkEnd, 10);
    if (!Number.isFinite(startNum) || !Number.isFinite(endNum) || startNum < 0 || endNum < startNum) {
      return showAlert(t.notice, t.adminWarnRoomNum, 'warn');
    }
    setBusy(true);
    try {
      const res = await api.bulkAddRoomsForFloor({
        floor: normalizeFloorValue(bulkFloor),
        prefix: bulkPrefix.trim().toUpperCase(),
        startNum,
        endNum,
        type: bulkType,
        beds: normalizeBedsFormula(bulkBeds, '1'),
      });
      SoundFX.playOperation();
      onStateUpdated(res.state);
      setShowBulkFloorModal(false);
      if (res.addedCount === 0) {
        showAlert(t.notice, t.adminFloorBulkNoneMsg, 'info');
      } else {
        showAlert(
          t.added,
          tf('adminFloorBulkDoneMsg', {
            added: res.addedCount,
            floor: formatFloorLabel(bulkFloor, floorLabels),
            skipped: res.skippedCount,
          }),
          'success'
        );
      }
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoAssignFloors = async () => {
    setBusy(true);
    try {
      const res = await api.autoAssignMissingFloors();
      SoundFX.playOperation();
      onStateUpdated(res.state);
      if (res.updatedCount === 0) {
        showAlert(t.notice, t.adminFloorAutoNoneMsg, 'info');
      } else {
        showAlert(
          t.updated,
          tf('adminFloorAutoDoneMsg', { count: res.updatedCount }),
          'success'
        );
      }
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRoomMaintenance = async (rm: RoomData) => {
    const isMaint = String(rm.status || '').trim() === 'تحت الصيانة';
    if (String(rm.status || '').trim() === 'مشغولة') {
      return showAlert(t.notAllowed, t.adminWarnMaintOcc, 'warn');
    }
    setBusy(true);
    try {
      const next = await api.setRoomMaintenance(rm.rowIndex, !isMaint);
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert(
        t.updated,
        !isMaint
          ? tf('adminRoomMaintOnMsg', { room: rm.number })
          : tf('adminRoomMaintOffMsg', { room: rm.number }),
        'success'
      );
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRoom || !editRoom.number.trim()) return;
    setBusy(true);
    try {
      const next = await api.updateRoom(
        editRoom.rowIndex,
        editRoom.number.trim().toUpperCase(),
        editRoom.type,
        normalizeBedsFormula(editRoom.beds, '1'),
        editRoom.images,
        editRoom.status === 'مشغولة' ? undefined : editRoom.isMaintenance,
        normalizeFloorValue(editRoom.floor)
      );
      SoundFX.playOperation();
      setEditRoom(null);
      onStateUpdated(next);
      showAlert(t.updated, t.adminRoomUpdatedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteRoom = async () => {
    if (!deleteRoomTarget) return;
    setBusy(true);
    try {
      const next = await api.deleteRoom(deleteRoomTarget.rowIndex);
      SoundFX.playOperation();
      setDeleteRoomTarget(null);
      onStateUpdated(next);
      showAlert(t.deleted, t.adminRoomDeletedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== Revenue & Smart Accounting Reports Modal ==================== */
  const handleRunReport = async (fromOverride?: string, toOverride?: string) => {
    const f = fromOverride ?? repFrom;
    const to = toOverride ?? repTo;
    if (!f || !to) return showAlert(t.notice, t.adminWarnDateRange, 'warn');
    setBusy(true);
    try {
      const res = await api.getCheckoutReportByRoom(f, to, true);
      setReportData(res);
      if (f === hubFromDate && to === hubToDate) {
        setLiveHubReport(res);
      }
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenRevenuesModal = (subTab: 'revenue' | 'employees' = 'revenue') => {
    setRevSubTab(subTab);
    setActiveReportModal('revenues');
    if (repFrom && repTo) {
      void handleRunReport(repFrom, repTo);
    }
  };

  const handleOpenNetProfitModal = () => {
    setActiveReportModal('net_profit');
    if (repFrom && repTo) {
      void handleRunReport(repFrom, repTo);
    }
  };

  const handleResetReport = () => {
    const defFrom = firstDayOfMonthIso();
    const defTo = todayIso();
    setRepFrom(defFrom);
    setRepTo(defTo);
    void handleRunReport(defFrom, defTo);
  };

  /* ==================== Immediate Media & Showcase Persistence ==================== */
  const persistSettingsPatch = async (
    patch: Record<string, unknown>,
    successMsg?: string
  ) => {
    setBusy(true);
    try {
      const next = await api.updateHotelSettings({
        hotelName: appState.hotelName,
        hotelPhone: appState.hotelPhone,
        hotelPhone1: appState.hotelPhone1,
        hotelPhone2: appState.hotelPhone2,
        hotelPhone3: appState.hotelPhone3,
        hotelAddress: appState.hotelAddress,
        hotelEmail: appState.hotelEmail,
        hotelMapUrl: appState.hotelMapUrl,
        hotelLocationQr: appState.hotelLocationQr,
        hotelLogo: appState.hotelLogo,
        hotelBarcode: appState.hotelBarcode,
        carouselTexts: appState.carouselTexts,
        carouselImages: appState.carouselImages,
        ...patch,
      });
      SoundFX.playOperation();
      onStateUpdated(next);
      if (successMsg) showAlert(t.saved, successMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLogoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const b64 = await fileToBase64(file);
    await persistSettingsPatch({ hotelLogo: b64, removeLogo: false }, t.adminLogoUpdatedMsg);
  };

  const handleRemoveLogo = async () => {
    await persistSettingsPatch(
      { hotelLogo: PROGRAM_ICON_URL, removeLogo: true },
      t.adminLogoResetMsg
    );
  };

  const handleCarouselFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const current = [...(appState.carouselImages || [])];
    const remainingSlots = Math.max(0, 10 - current.length);
    if (remainingSlots === 0) {
      return showAlert(t.maxLimit, t.adminWarnMaxCarouselImg, 'warn');
    }
    const added = await Promise.all(files.slice(0, remainingSlots).map((f) => fileToBase64(f)));
    await persistSettingsPatch(
      { carouselImages: [...current, ...added].slice(0, 10) },
      t.adminCarouselImgAddedMsg
    );
  };

  const handleDeleteCarouselImage = async (idx: number) => {
    const nextImages = (appState.carouselImages || []).filter((_, i) => i !== idx);
    await persistSettingsPatch({ carouselImages: nextImages });
  };

  const handleAddCarouselText = async () => {
    const txt = newCarouselText.trim();
    if (!txt) return;
    if ((appState.carouselTexts || []).length >= 10) {
      return showAlert(t.maxLimit, t.adminWarnMaxCarouselTxt, 'warn');
    }
    setNewCarouselText('');
    await persistSettingsPatch({ carouselTexts: [...(appState.carouselTexts || []), txt] });
  };

  const handleSaveCarouselTextAt = async (idx: number) => {
    const updated = editableTexts.map((txt) => txt.trim()).filter(Boolean);
    if (!editableTexts[idx]?.trim()) return;
    await persistSettingsPatch({ carouselTexts: updated }, t.adminPhraseUpdatedMsg);
  };

  const handleDeleteCarouselText = async (idx: number) => {
    const nextTexts = (appState.carouselTexts || []).filter((_, i) => i !== idx);
    await persistSettingsPatch({ carouselTexts: nextTexts });
  };

  const selectedMediaRoom =
    appState.rooms.find((r) => r.rowIndex === mediaRoomRowIndex) || appState.rooms[0] || null;

  const handleRoomPhotosSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!selectedMediaRoom || files.length === 0) return;
    const existing = selectedMediaRoom.images || [];
    const remaining = Math.max(0, 5 - existing.length);
    if (remaining === 0) {
      return showAlert(t.maxLimit, t.adminWarnMaxRoomImg, 'warn');
    }
    const added = await Promise.all(files.slice(0, remaining).map((f) => fileToBase64(f)));
    setBusy(true);
    try {
      const next = await api.updateRoom(
        selectedMediaRoom.rowIndex,
        selectedMediaRoom.number,
        selectedMediaRoom.type,
        selectedMediaRoom.beds,
        [...existing, ...added].slice(0, 5),
        selectedMediaRoom.status === 'مشغولة'
          ? undefined
          : selectedMediaRoom.status === 'تحت الصيانة'
      );
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert(
        t.added,
        tf('adminRoomPhotosAddedMsg', { room: selectedMediaRoom.number }),
        'success'
      );
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRoomPhoto = async (imgIdx: number) => {
    if (!selectedMediaRoom) return;
    const nextImgs = (selectedMediaRoom.images || []).filter((_, i) => i !== imgIdx);
    setBusy(true);
    try {
      const next = await api.updateRoom(
        selectedMediaRoom.rowIndex,
        selectedMediaRoom.number,
        selectedMediaRoom.type,
        selectedMediaRoom.beds,
        nextImgs,
        selectedMediaRoom.status === 'مشغولة'
          ? undefined
          : selectedMediaRoom.status === 'تحت الصيانة'
      );
      SoundFX.playOperation();
      onStateUpdated(next);
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== Location & Contact ==================== */
  const handleDetectCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return showAlert(t.notice, t.adminWarnNoGeo, 'warn');
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setHotelMapUrl(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`);
        showAlert(t.adminGpsCapturedTitle, t.adminGpsCapturedMsg, 'success');
      },
      () => {
        showAlert(t.adminGpsFailTitle, t.adminGpsFailMsg, 'warn');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveLocation = async () => {
    const raw = hotelMapUrl.trim();
    if (!raw) {
      await persistSettingsPatch(
        { hotelMapUrl: '', hotelLocationQr: '', clearLocation: true },
        t.adminLocationRemovedMsg
      );
      return;
    }
    const clean = normalizeMapUrl(raw);
    if (!clean) {
      return showAlert(t.adminInvalidMapTitle, t.adminInvalidMapMsg, 'warn');
    }
    const qr = generateQrPngDataUrl(clean, 240, { icon: 'location' });
    await persistSettingsPatch(
      { hotelMapUrl: clean, hotelLocationQr: qr, clearLocation: false },
      t.adminLocationSavedMsg
    );
  };

  const handleSaveContact = async () => {
    if (!hotelName.trim()) {
      return showAlert(t.notice, t.adminWarnHotelName, 'warn');
    }
    await persistSettingsPatch(
      {
        hotelName: hotelName.trim(),
        hotelPhone: hotelPhone.trim(),
        hotelPhone1: hotelPhone1.trim(),
        hotelPhone2: hotelPhone2.trim(),
        hotelPhone3: hotelPhone3.trim(),
        hotelAddress: hotelAddress.trim(),
        hotelEmail: hotelEmail.trim(),
      },
      t.adminContactSavedMsg
    );
  };

  const hasCustomLogo = Boolean(
    appState.hasCustomLogo ||
      (appState.hotelLogo &&
        appState.hotelLogo !== PROGRAM_ICON_URL &&
        appState.hotelLogo !== '/pwa-192x192.png' &&
        appState.hotelLogo !== 'https://i.imgur.com/vunp4Ja.jpeg')
  );
  const candidateMapUrl = appState.hotelMapUrl || normalizedMapPreviewUrl || '';
  const effectiveMapLink = isSafeHttpUrl(candidateMapUrl) ? candidateMapUrl : '';

  const hotelUniqueUrl = useMemo(() => {
    const raw = String(appState.appWebUrl || '').trim();
    if (raw) return raw;
    if (typeof window === 'undefined') return '';
    if (appState.hotelId) {
      return `${window.location.origin}/?hotel=${encodeURIComponent(appState.hotelId)}`;
    }
    return window.location.origin;
  }, [appState.appWebUrl, appState.hotelId]);

  const autoGeneratedLinkQr = useMemo(() => {
    if (!hotelUniqueUrl) return '';
    return generateQrPngDataUrl(hotelUniqueUrl, 360, { icon: 'link' });
  }, [hotelUniqueUrl]);

  const effectiveBarcodePreview = autoGeneratedLinkQr || appState.hotelBarcode || '';

  const licenseActive = appState.licenseActive ?? appState.isActivated ?? true;
  const licenseExpiryDate = String(appState.licenseExpiryDate || '').trim();
  const licenseExpiredByDate = Boolean(
    licenseExpiryDate &&
      !Number.isNaN(new Date(`${licenseExpiryDate}T23:59:59.999`).getTime()) &&
      Date.now() > new Date(`${licenseExpiryDate}T23:59:59.999`).getTime()
  );
  const licenseRemainingDays = useMemo(() => {
    if (!licenseActive || !licenseExpiryDate || licenseExpiredByDate) return null;
    const targetMs = new Date(`${licenseExpiryDate}T23:59:59.999`).getTime();
    if (Number.isNaN(targetMs)) return null;
    return Math.max(0, Math.ceil((targetMs - Date.now()) / 86400000));
  }, [licenseActive, licenseExpiryDate, licenseExpiredByDate]);

  const licenseStatusText = !licenseActive
    ? t.devStatusStopped
    : !licenseExpiryDate
      ? t.devStatusOpen
      : licenseExpiredByDate
        ? tf('devStatusExpired', { date: licenseExpiryDate })
        : tf('devStatusActiveUntil', { date: licenseExpiryDate });

  const licenseDotClass = !licenseActive
    ? 'bg-rose-500'
    : licenseExpiredByDate
      ? 'bg-amber-500'
      : 'bg-emerald-500';
  const licenseTextClass = !licenseActive
    ? 'text-rose-600 dark:text-rose-400'
    : licenseExpiredByDate
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-600 dark:text-emerald-400';

  const handleCopyHotelLink = async () => {
    if (!hotelUniqueUrl) return;
    try {
      await navigator.clipboard.writeText(hotelUniqueUrl);
      SoundFX.playOperation();
      showAlert(t.copied, t.adminCopyLinkMsg, 'success');
    } catch {
      showAlert(t.notice, t.adminCopyManualMsg, 'info');
    }
  };

  const handleGenerateLinkBarcode = async () => {
    if (!autoGeneratedLinkQr) {
      return showAlert(t.notice, t.adminQrGenErr, 'warn');
    }
    await persistSettingsPatch(
      { hotelBarcode: autoGeneratedLinkQr, removeBarcode: false },
      t.adminQrSavedMsg
    );
  };

  const handleDownloadBarcode = () => {
    if (!effectiveBarcodePreview) return;
    const link = document.createElement('a');
    link.href = effectiveBarcodePreview;
    link.download = `hotel-qr-${appState.hotelId || 'barcode'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const dailySummary = useMemo(() => {
    const roomsList = appState.rooms || [];
    const occupied = roomsList.filter((r) => String(r.status || '').trim() === 'مشغولة').length;
    const available = roomsList.filter((r) => String(r.status || 'متاحة').trim() === 'متاحة').length;
    const cleaning = roomsList.filter((r) => String(r.status || '').trim() === 'تحت التنظيف').length;
    const maintenance = roomsList.filter((r) => String(r.status || '').trim() === 'تحت الصيانة').length;
    const todayStr = getLocalTodayIso();
    const dueCheckout = roomsList.filter((r) => Boolean(getRoomDueStatus(r, todayStr))).length;
    return { occupied, available, cleaning, maintenance, dueCheckout };
  }, [appState.rooms]);

  const floorOccupancyStats = useMemo(() => {
    const roomsList = appState.rooms || [];
    let unassignedCount = 0;
    const distinctFloors = new Set<string>(FLOOR_PRESETS);
    for (const r of roomsList) {
      const f = normalizeFloorValue(r.floor);
      if (!f) unassignedCount++;
      else distinctFloors.add(f);
    }
    const options = Array.from(distinctFloors).sort(compareFloors);
    return { unassignedCount, options };
  }, [appState.rooms]);

  const filteredAdminRooms = useMemo(() => {
    const roomsList = appState.rooms || [];
    if (roomStatusFilter === 'ALL') return roomsList;
    const todayStr = getLocalTodayIso();
    return roomsList.filter((rm) => {
      const st = String(rm.status || 'متاحة').trim();
      if (roomStatusFilter === 'AVAILABLE') return st === 'متاحة';
      if (roomStatusFilter === 'OCCUPIED') return st === 'مشغولة';
      if (roomStatusFilter === 'CLEANING') return st === 'تحت التنظيف';
      if (roomStatusFilter === 'MAINTENANCE') return st === 'تحت الصيانة';
      if (roomStatusFilter === 'DUE_CHECKOUT') return Boolean(getRoomDueStatus(rm, todayStr));
      return true;
    });
  }, [appState.rooms, roomStatusFilter]);

  const toggleRoomStatusFilter = (
    next: 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'MAINTENANCE' | 'DUE_CHECKOUT'
  ) => {
    setRoomStatusFilter((prev) => (prev === next ? 'ALL' : next));
  };

  const getRoleLabel = (role?: EmployeeAccessRole): string => {
    switch (role) {
      case 'reception':
        return t.roleReception;
      case 'housekeeping':
        return t.roleHousekeeping;
      case 'accountant':
        return t.roleAccountant;
      default:
        return t.roleFull;
    }
  };

  const handleExportHotelCsv = () => {
    try {
      const esc = (v: unknown): string => {
        const s = String(v ?? '');
        if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      };
      const headers = [
        'Room',
        'Floor',
        'Type',
        'Beds',
        'Status',
        'GuestName',
        'Phone',
        'Company',
        'FromDate',
        'ToDate',
        'Nights',
        'GuestsCount',
        'Price',
        'DiscountPercent',
        'DiscountAmount',
        'TotalAmount',
        'PaidAmount',
        'RemainingAmount',
        'PaymentMethod',
        'Notes',
        'LastModifiedBy',
        'HasBooking',
        'BookingStatus',
        'BookingCustomer',
        'BookingPhone',
        'BookingFrom',
        'BookingTo',
        'BookingPrice',
        'BookingDeposit',
        'BookingPayment',
        'BookingBy',
      ];
      const rows = (appState.rooms || []).map((r) =>
        [
          r.number,
          r.floor || '',
          r.type,
          r.beds,
          r.status,
          r.guestName,
          r.phone,
          r.companyName,
          r.fromDate,
          r.toDate,
          r.nights,
          r.guestsCount,
          r.price,
          r.discountPercent ?? '',
          r.discountAmount ?? '',
          r.totalAmount ?? '',
          r.paidAmount,
          r.remainingAmount,
          r.paymentMethod,
          r.notes,
          r.lastModifiedBy,
          r.hasBooking ? 'Yes' : 'No',
          r.bookingStatus,
          r.bookingCustomer,
          r.bookingPhone,
          r.bookingFrom,
          r.bookingTo,
          r.bookingPrice,
          r.bookingDeposit,
          r.bookingPayment,
          r.bookingBy,
        ]
          .map(esc)
          .join(',')
      );
      const csvContent = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const dateStamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `rtm-hotel-${appState.hotelId || 'export'}-${dateStamp}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      SoundFX.playOperation();
      showAlert(t.saved, t.adminCsvSavedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-5">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--theme-border-soft)]">
        <div className="flex items-center gap-2 min-w-0">
          <h4 className="text-lg sm:text-xl font-extrabold mb-0 truncate">{t.adminHeaderTitle}</h4>
        </div>
        <div className="flex items-center flex-nowrap gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportHotelCsv}
            className="btn-grad-secondary shrink-0 w-10 h-10 p-0 sm:w-auto sm:h-auto sm:px-3 sm:py-2 sm:min-h-[40px] text-[11px] sm:text-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5"
            title={t.adminExportCsvBtn}
            aria-label={t.adminExportCsvBtn}
          >
            <FileSpreadsheet className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden sm:inline">{t.adminExportCsvBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowFirebaseData(true)}
            className="btn-grad-info shrink-0 w-10 h-10 p-0 sm:w-auto sm:h-auto sm:px-4 sm:py-2 sm:min-h-[40px] text-[11px] sm:text-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5"
            title={t.adminFirebaseDataBtn}
            aria-label={t.adminFirebaseDataBtn}
          >
            <Database className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden sm:inline">{t.adminFirebaseDataBtn}</span>
          </button>
          <button
            type="button"
            onClick={onGoToDashboard}
            className="btn-grad-success shrink-0 w-10 h-10 p-0 sm:w-auto sm:h-auto sm:px-4 sm:py-2 sm:min-h-[40px] text-[11px] sm:text-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5"
            title={t.adminBackToRoomsBtn}
            aria-label={t.adminBackToRoomsBtn}
          >
            <LayoutGrid className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden sm:inline">{t.adminBackToRoomsBtn}</span>
          </button>
        </div>
      </div>

      <datalist id="admin-floor-presets">
        {FLOOR_PRESETS.map((fp) => (
          <option key={fp} value={fp}>
            {formatFloorLabel(fp, floorLabels)}
          </option>
        ))}
      </datalist>

      {/* Row 1: Employees & Rooms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Employees Card */}
        <section className="card-custom p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[var(--theme-border-soft)]">
              <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-0">
                {t.adminEmployeesTitle}
              </h5>
              <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
                {appState.employees.length}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2 mb-3">
              <input
                type="text"
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder={t.adminEmpNamePh}
                className="hotel-input col-span-6 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={empPass}
                onChange={(e) => setEmpPass(e.target.value)}
                placeholder={t.adminEmpPassPh}
                className="hotel-input col-span-4 px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleAddEmployee}
                className="btn-grad-primary col-span-2 min-h-[40px] text-base"
              >
                +
              </button>
            </div>

            <div className="divide-y divide-[var(--theme-border-soft)] mb-3">
              {appState.employees.length === 0 ? (
                <div className="py-3 text-center text-xs text-[var(--theme-text-muted)]">
                  {t.adminNoEmployees}
                </div>
              ) : (
                appState.employees.map((emp, idx) => {
                  const totalSalary = Math.round(Number(emp.salary || 0));
                  const advancesSum = empAdvancesMap.get(emp.name) || 0;
                  const remainingSalary = Math.max(0, totalSalary - advancesSum);
                  return (
                    <div key={emp.name} className="flex items-center justify-between py-2.5 gap-2 text-sm">
                      <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-bold">{emp.name}</span>
                        {emp.accessRole && emp.accessRole !== 'full' && (
                          <span className="px-2 py-0.5 rounded bg-[var(--theme-accent-primary)]/12 text-[var(--theme-accent-primary)] text-[10px] font-bold">
                            {getRoleLabel(emp.accessRole)}
                          </span>
                        )}
                        {totalSalary > 0 &&
                          (advancesSum > 0 ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tabular-nums">
                              <span className="text-[var(--theme-text-muted)]">
                                {tf('adminEmpSalaryInline', {
                                  salary: totalSalary.toLocaleString(),
                                })}
                              </span>
                              <span className="text-[var(--theme-text-muted)]">·</span>
                              <span className="text-emerald-600 dark:text-emerald-400">
                                {tf('adminEmpRemainingInline', {
                                  remaining: remainingSalary.toLocaleString(),
                                })}
                              </span>
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              ({totalSalary.toLocaleString()} {t.currencyIqd})
                            </span>
                          ))}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setEditEmp({
                              idx,
                              originalName: emp.name,
                              name: emp.name,
                              pass: '',
                              salary: String(totalSalary),
                              accessRole: emp.accessRole || 'full',
                            })
                          }
                          className="btn-grad-warning px-3 py-1.5 text-xs rounded-lg"
                        >
                          {t.edit}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteEmpTarget({ idx, name: emp.name })}
                          className="btn-grad-danger px-3 py-1.5 text-xs rounded-lg"
                        >
                          {t.delete}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

          </div>

          <div className="border-t border-[var(--theme-border-soft)] pt-3 mt-auto space-y-2.5">
            <h6 className="font-bold text-sm mb-2">{t.adminChangeAdminPassTitle}</h6>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminCurrPassLabel}</label>
                <input
                  type="password"
                  value={currAdminPass}
                  onChange={(e) => setCurrAdminPass(e.target.value)}
                  placeholder={t.adminCurrPassLabel}
                  className="hotel-input w-full px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminNewPassLabel}</label>
                <input
                  type="password"
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  placeholder={t.adminNewPassLabel}
                  className="hotel-input w-full px-3 py-1.5 text-sm"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleChangeAdminPass}
              className="btn-grad-secondary w-full py-2 text-xs"
            >
              {t.adminUpdateAdminPassBtn}
            </button>

            <div className="pt-2.5 border-t border-[var(--theme-border-soft)] flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <EyeOff className="w-3.5 h-3.5 text-[var(--theme-accent-primary)] shrink-0" />
                  <span className="font-bold text-xs text-[var(--theme-text-main)]">
                    {t.adminHideLoginToggleLabel}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-[var(--theme-text-muted)] leading-relaxed mb-0">
                  {t.adminHideLoginToggleHint}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(appState.hideLoginButton)}
                aria-label={t.adminHideLoginToggleLabel}
                disabled={busy}
                onClick={() =>
                  void persistSettingsPatch({
                    hideLoginButton: !appState.hideLoginButton,
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-60 mt-0.5 ${
                  appState.hideLoginButton
                    ? 'bg-[var(--theme-accent-primary)] border-[var(--theme-accent-primary)]'
                    : 'bg-slate-300 dark:bg-slate-700 border-[var(--theme-border-soft)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                    appState.hideLoginButton
                      ? isRtl
                        ? '-translate-x-5'
                        : 'translate-x-5'
                      : isRtl
                        ? '-translate-x-1'
                        : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="pt-2.5 border-t border-[var(--theme-border-soft)] flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-1.5">
                <EyeOff className="w-3.5 h-3.5 text-[var(--theme-accent-primary)] shrink-0" />
                <span className="font-bold text-xs text-[var(--theme-text-main)]">
                  {t.adminHideServicesToggleLabel}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(appState.hideServicesButton)}
                aria-label={t.adminHideServicesToggleLabel}
                disabled={busy}
                onClick={() =>
                  void persistSettingsPatch({
                    hideServicesButton: !appState.hideServicesButton,
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-60 ${
                  appState.hideServicesButton
                    ? 'bg-[var(--theme-accent-primary)] border-[var(--theme-accent-primary)]'
                    : 'bg-slate-300 dark:bg-slate-700 border-[var(--theme-border-soft)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                    appState.hideServicesButton
                      ? isRtl
                        ? '-translate-x-5'
                        : 'translate-x-5'
                      : isRtl
                        ? '-translate-x-1'
                        : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Rooms Card */}
        <div className="lg:relative">
        <section className="card-custom p-5 flex flex-col lg:absolute lg:inset-0">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[var(--theme-border-soft)]">
            <div className="flex items-center gap-2 min-w-0">
              <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-0 truncate">
                {t.adminRoomsMgmtTitle}
              </h5>
              <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
                ({appState.rooms.length})
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {floorOccupancyStats.unassignedCount > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAutoAssignFloors}
                  className="btn-grad-secondary px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 disabled:opacity-50"
                  title={t.adminFloorAutoBtn}
                >
                  <Wand2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.adminFloorAutoBtn}</span>
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowBulkFloorModal(true)}
                className="btn-grad-info px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 disabled:opacity-50"
                title={t.adminFloorBulkBtn}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>{t.adminFloorBulkBtn}</span>
              </button>
            </div>
          </div>
          {/* Room Status Summary (2x3 Grid) directly above Add Room Form */}
          <div className="grid grid-cols-2 gap-2 mb-3">
            <button
              type="button"
              onClick={() => toggleRoomStatusFilter('AVAILABLE')}
              className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer ${
                roomStatusFilter === 'AVAILABLE'
                  ? 'border-emerald-500 bg-emerald-500/12 ring-1 ring-emerald-500/40'
                  : 'border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] hover:border-emerald-500/50'
              }`}
            >
              <span className="text-[11px] font-bold text-[var(--theme-text-muted)] truncate">
                {t.adminSumAvailable}
              </span>
              <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {dailySummary.available}
              </span>
            </button>
            <button
              type="button"
              onClick={() => toggleRoomStatusFilter('OCCUPIED')}
              className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer ${
                roomStatusFilter === 'OCCUPIED'
                  ? 'border-rose-500 bg-rose-500/12 ring-1 ring-rose-500/40'
                  : 'border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] hover:border-rose-500/50'
              }`}
            >
              <span className="text-[11px] font-bold text-[var(--theme-text-muted)] truncate">
                {t.adminSumOccupied}
              </span>
              <span className="text-sm font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                {dailySummary.occupied}
              </span>
            </button>
            <button
              type="button"
              onClick={() => toggleRoomStatusFilter('CLEANING')}
              className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer ${
                roomStatusFilter === 'CLEANING'
                  ? 'border-sky-500 bg-sky-500/12 ring-1 ring-sky-500/40'
                  : 'border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] hover:border-sky-500/50'
              }`}
            >
              <span className="text-[11px] font-bold text-[var(--theme-text-muted)] truncate">
                {t.adminSumCleaning}
              </span>
              <span className="text-sm font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                {dailySummary.cleaning}
              </span>
            </button>
            <button
              type="button"
              onClick={() => toggleRoomStatusFilter('MAINTENANCE')}
              className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer ${
                roomStatusFilter === 'MAINTENANCE'
                  ? 'border-slate-500 bg-slate-500/15 ring-1 ring-slate-500/40'
                  : 'border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] hover:border-slate-500/50'
              }`}
            >
              <span className="text-[11px] font-bold text-[var(--theme-text-muted)] truncate">
                {t.adminSumMaintenance}
              </span>
              <span className="text-sm font-extrabold text-slate-600 dark:text-slate-300 tabular-nums">
                {dailySummary.maintenance}
              </span>
            </button>
            <button
              type="button"
              onClick={() => toggleRoomStatusFilter('DUE_CHECKOUT')}
              className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer ${
                roomStatusFilter === 'DUE_CHECKOUT'
                  ? 'border-amber-500 bg-amber-500/12 ring-1 ring-amber-500/40'
                  : 'border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] hover:border-amber-500/50'
              }`}
            >
              <span className="text-[11px] font-bold text-[var(--theme-text-muted)] truncate">
                {t.adminSumDueToday}
              </span>
              <span className="text-sm font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                {dailySummary.dueCheckout}
              </span>
            </button>
            <div className="rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[var(--theme-text-muted)] truncate">
                {t.adminSumOpenReq}
              </span>
              <span className="text-sm font-extrabold text-[var(--theme-text-main)] tabular-nums">
                {openServiceRequestsCount}
              </span>
            </div>
          </div>

          <div className="space-y-2 mb-3">
            <div className="grid grid-cols-12 gap-2">
              <select
                value={roomFloor}
                onChange={(e) => setRoomFloor(e.target.value)}
                required
                aria-label={t.adminColFloor}
                className="hotel-select col-span-4 px-2 py-2 text-sm"
              >
                <option value="">{t.adminFloorSelectPh}</option>
                {floorOccupancyStats.options.map((fp) => (
                  <option key={fp} value={fp}>
                    {formatFloorLabel(fp, floorLabels)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value.toUpperCase())}
                placeholder="R101"
                className="hotel-input col-span-5 px-3 py-2 text-sm uppercase"
              />
              <input
                type="text"
                value={roomBeds}
                onChange={(e) => setRoomBeds(e.target.value)}
                placeholder={t.adminBedsPlaceholder}
                className="hotel-input col-span-3 px-2 py-2 text-sm text-center tabular-nums"
              />
            </div>
            <div className="grid grid-cols-12 gap-2">
              <select
                value={roomType}
                onChange={(e) => setRoomType(e.target.value as RoomType)}
                className="hotel-select col-span-9 px-2.5 py-2 text-sm"
              >
                {ROOM_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {trType(rt)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={handleAddRoom}
                className="btn-grad-primary col-span-3 min-h-[40px] text-base font-extrabold"
              >
                +
              </button>
            </div>
          </div>

          <div className="overflow-y-auto max-h-[340px] lg:max-h-none lg:flex-1 lg:min-h-0 border border-[var(--theme-border-soft)] rounded-xl">
            <table className="w-full text-center text-xs">
              <thead className="bg-[var(--theme-surface-light)] border-b border-[var(--theme-border-soft)] sticky top-0 font-extrabold">
                <tr>
                  <th className="py-2 px-1.5">{t.adminColNum}</th>
                  <th className="py-2 px-1.5">{t.adminColFloor}</th>
                  <th className="py-2 px-1.5">{t.adminColType}</th>
                  <th className="py-2 px-1.5">{t.adminColBeds}</th>
                  <th className="py-2 px-1.5">{t.adminColStatus}</th>
                  <th className="py-2 px-1.5">{t.adminColAction}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--theme-border-soft)]">
                {filteredAdminRooms.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-[var(--theme-text-muted)]">
                      {appState.rooms.length === 0 ? t.adminNoRoomsAdded : t.dashNoMatchingRooms}
                    </td>
                  </tr>
                ) : (
                  filteredAdminRooms.map((rm) => {
                    const st = String(rm.status || 'متاحة').trim();
                    const isMaint = st === 'تحت الصيانة';
                    const isOcc = st === 'مشغولة';
                    const isClean = st === 'تحت التنظيف';
                    const dotCls = isMaint
                      ? 'bg-slate-500'
                      : isClean
                        ? 'bg-sky-500'
                        : isOcc
                          ? 'bg-rose-500'
                          : 'bg-emerald-500';
                    const txtCls = isMaint
                      ? 'text-slate-600 dark:text-slate-300'
                      : isClean
                        ? 'text-sky-700 dark:text-sky-300'
                        : isOcc
                          ? 'text-rose-700 dark:text-rose-300'
                          : 'text-emerald-700 dark:text-emerald-300';
                    const cleanFloor = normalizeFloorValue(rm.floor);

                    return (
                      <tr key={rm.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors">
                        <td className="py-2 px-1.5 font-extrabold font-mono-nums">{rm.number}</td>
                        <td className="py-2 px-1.5">
                          {cleanFloor ? (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-[var(--theme-surface-light)] border border-[var(--theme-border-soft)] text-[10px] font-bold text-[var(--theme-text-main)] whitespace-nowrap">
                              {formatFloorLabel(cleanFloor, floorLabels)}
                            </span>
                          ) : (
                            <span className="text-[var(--theme-text-muted)]">—</span>
                          )}
                        </td>
                        <td className="py-2 px-1.5">{trType(rm.type)}</td>
                        <td className="py-2 px-1.5 tabular-nums">{rm.beds}</td>
                        <td className="py-2 px-1.5">
                          <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${txtCls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`} />
                            <span>{trStatus(st)}</span>
                          </span>
                        </td>
                        <td className="py-2 px-1.5">
                          <div className="flex items-center justify-center gap-1 flex-wrap">
                            <button
                              type="button"
                              disabled={busy || isOcc}
                              onClick={() => handleToggleRoomMaintenance(rm)}
                              className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer disabled:opacity-45 ${
                                isMaint ? 'btn-grad-success' : 'btn-grad-secondary'
                              }`}
                            >
                              {isMaint ? t.adminMaintActivate : t.adminMaintSet}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditRoom({
                                  rowIndex: rm.rowIndex,
                                  number: rm.number,
                                  floor: rm.floor || '',
                                  type: (ROOM_TYPES.includes(rm.type as RoomType)
                                    ? rm.type
                                    : 'مفردة') as RoomType,
                                  beds: rm.beds,
                                  status: st,
                                  isMaintenance: isMaint,
                                  images: rm.images || [],
                                })
                              }
                              className="btn-grad-warning px-2 py-1 rounded-md text-[10px]"
                            >
                              {t.edit}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteRoomTarget(rm)}
                              className="btn-grad-danger px-2 py-1 rounded-md text-[10px]"
                            >
                              {t.delete}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
        </div>
      </div>

      {/* Row 1.5: Financial & Smart Accounting Hub (Clean 4-Button Architecture) */}
      <section className="card-custom p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--theme-border-soft)]">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[var(--theme-accent-primary)] shrink-0" />
            <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-0">
              {t.hubTitle}
            </h5>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-[10px] font-bold text-[var(--theme-text-muted)] mb-0.5">
                {t.rmFromDateLabel}
              </label>
              <input
                type="date"
                value={hubFromDate}
                onChange={(e) => setHubFromDate(e.target.value)}
                className="hotel-input px-2.5 py-1.5 text-xs font-semibold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[var(--theme-text-muted)] mb-0.5">
                {t.rmToDateLabel}
              </label>
              <input
                type="date"
                value={hubToDate}
                onChange={(e) => setHubToDate(e.target.value)}
                className="hotel-input px-2.5 py-1.5 text-xs font-semibold tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Live Financial Comparison Strip */}
        <div className="rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] overflow-hidden">
          <div className="grid grid-cols-2 md:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-x-reverse divide-[var(--theme-border-soft)] text-center">
            <div className="p-3">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {t.acctGrossRevenue}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {liveComparison.grossRevenue.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {t.acctTotalExpenses}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                {liveComparison.totalExpenses.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {t.acctTotalSalaries}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-orange-600 dark:text-orange-400 tabular-nums mt-0.5">
                {liveComparison.totalSalaries.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {t.acctTotalAdvances}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                {liveComparison.totalAdvances.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {tf('acctTaxDeducted', { rate: liveComparison.taxRate })}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-slate-700 dark:text-slate-300 tabular-nums mt-0.5">
                {liveComparison.taxAmount.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="p-3 bg-black/[0.02] dark:bg-white/[0.03]">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {t.acctFinalNetProfit}
              </div>
              <div
                className={`text-sm sm:text-base font-extrabold tabular-nums mt-0.5 ${
                  liveComparison.netProfit >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {liveComparison.netProfit.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
          </div>

          <div className="px-4 py-2.5 border-t border-[var(--theme-border-soft)] bg-[var(--app-surface)] space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-[var(--theme-text-muted)]">
              <span>{t.acctComparisonTitle}</span>
              <span className="tabular-nums">
                {t.acctGrossRevenue}: {liveComparison.grossRevenue.toLocaleString()} vs{' '}
                {t.acctTotalDeductions}:{' '}
                {(liveComparison.totalDeductions + liveComparison.taxAmount).toLocaleString()}{' '}
                {t.currencyIqd}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
              {liveComparison.totalExpenses > 0 && (
                <div
                  style={{
                    width: `${Math.min(100, (liveComparison.totalExpenses / liveComparison.maxScale) * 100)}%`,
                  }}
                  className="bg-rose-500 h-full"
                  title={t.acctTotalExpenses}
                />
              )}
              {liveComparison.totalSalaries > 0 && (
                <div
                  style={{
                    width: `${Math.min(100, (liveComparison.totalSalaries / liveComparison.maxScale) * 100)}%`,
                  }}
                  className="bg-orange-500 h-full"
                  title={t.acctTotalSalaries}
                />
              )}
              {liveComparison.totalAdvances > 0 && (
                <div
                  style={{
                    width: `${Math.min(100, (liveComparison.totalAdvances / liveComparison.maxScale) * 100)}%`,
                  }}
                  className="bg-amber-500 h-full"
                  title={t.acctTotalAdvances}
                />
              )}
              {liveComparison.taxAmount > 0 && (
                <div
                  style={{
                    width: `${Math.min(100, (liveComparison.taxAmount / liveComparison.maxScale) * 100)}%`,
                  }}
                  className="bg-slate-500 h-full"
                  title={tf('acctTaxDeducted', { rate: liveComparison.taxRate })}
                />
              )}
              {liveComparison.netProfit > 0 && (
                <div
                  style={{
                    width: `${Math.min(100, (liveComparison.netProfit / liveComparison.maxScale) * 100)}%`,
                  }}
                  className="bg-emerald-500 h-full"
                  title={t.acctFinalNetProfit}
                />
              )}
            </div>
          </div>
        </div>

        {/* 5 Dedicated Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setShowExpensesModal(true)}
            className="group flex items-start gap-3 p-4 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] hover:border-rose-500/60 hover:bg-rose-500/[0.04] text-start transition cursor-pointer shadow-xs"
          >
            <div className="w-10 h-10 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <Receipt className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[var(--theme-text-main)] leading-snug">
                {t.hubBtnExpenses}
              </div>
              <div className="text-[11px] font-semibold text-[var(--theme-text-muted)] mt-0.5 leading-snug">
                {t.hubBtnExpensesSub}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setShowVouchersModal(true)}
            className="group flex items-start gap-3 p-4 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] hover:border-indigo-500/60 hover:bg-indigo-500/[0.04] text-start transition cursor-pointer shadow-xs"
          >
            <div className="w-10 h-10 rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <ScrollText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[var(--theme-text-main)] leading-snug">
                {t.hubBtnVouchers}
              </div>
              <div className="text-[11px] font-semibold text-[var(--theme-text-muted)] mt-0.5 leading-snug">
                {t.hubBtnVouchersSub}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleOpenRevenuesModal('revenue')}
            className="group flex items-start gap-3 p-4 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] hover:border-blue-500/60 hover:bg-blue-500/[0.04] text-start transition cursor-pointer shadow-xs"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-500/12 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[var(--theme-text-main)] leading-snug">
                {t.hubBtnRevenues}
              </div>
              <div className="text-[11px] font-semibold text-[var(--theme-text-muted)] mt-0.5 leading-snug">
                {t.hubBtnRevenuesSub}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setHrInitialEmpName(undefined);
              setShowHrModal(true);
            }}
            className="group flex items-start gap-3 p-4 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] hover:border-amber-500/60 hover:bg-amber-500/[0.04] text-start transition cursor-pointer shadow-xs"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[var(--theme-text-main)] leading-snug">
                {t.hubBtnHr}
              </div>
              <div className="text-[11px] font-semibold text-[var(--theme-text-muted)] mt-0.5 leading-snug">
                {t.hubBtnHrSub}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={handleOpenNetProfitModal}
            className="group flex items-start gap-3 p-4 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] hover:border-emerald-500/60 hover:bg-emerald-500/[0.04] text-start transition cursor-pointer shadow-xs"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <Calculator className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[var(--theme-text-main)] leading-snug">
                {t.hubBtnNetProfit}
              </div>
              <div className="text-[11px] font-semibold text-[var(--theme-text-muted)] mt-0.5 leading-snug">
                {t.hubBtnNetProfitSub}
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Row 2: Media, Branding & QR */}
      <section className="card-custom p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--theme-border-soft)]">
          <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-0">
            {t.adminMediaSectionTitle}
          </h5>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Col 1: Hotel Logo + Hotel Barcode */}
          <div className="hotel-subtle-box p-3.5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">{t.adminLogoTitle}</h6>
                <span
                  className={`text-[11px] font-bold ${
                    hasCustomLogo ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--theme-text-muted)]'
                  }`}
                >
                  {hasCustomLogo ? t.adminLogoCustom : t.adminLogoDefault}
                </span>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2 mb-2 min-h-[92px] flex items-center justify-center">
                <HotelLogo
                  src={getEffectiveLogoSrc(brand)}
                  alt={t.publicLogoAlt}
                  className="max-h-[80px] max-w-full rounded-lg"
                />
              </div>
              <div className="flex gap-2">
                <input
                  ref={logoFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleLogoFileSelected}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => logoFileRef.current?.click()}
                  className="btn-grad-primary flex-1 py-1.5 text-xs"
                >
                  {t.adminChooseLogoBtn}
                </button>
                <button
                  type="button"
                  disabled={busy || !hasCustomLogo}
                  onClick={handleRemoveLogo}
                  className="btn-grad-danger px-3 py-1.5 text-xs disabled:opacity-45"
                >
                  {t.remove}
                </button>
              </div>
            </div>

            <div className="border-t border-[var(--theme-border-soft)] pt-3">
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">{t.adminHotelQrTitle}</h6>
                <span
                  className={`text-[11px] font-bold ${
                    effectiveBarcodePreview
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--theme-text-muted)]'
                  }`}
                >
                  {appState.hotelBarcode
                    ? t.adminQrSavedBadge
                    : effectiveBarcodePreview
                      ? t.adminQrAutoBadge
                      : t.adminQrNoneBadge}
                </span>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2 mb-2 min-h-[110px] flex items-center justify-center">
                {effectiveBarcodePreview ? (
                  <img
                    src={effectiveBarcodePreview}
                    alt={t.printHotelBarcodeAlt}
                    className="max-h-[96px] max-w-full object-contain rounded-lg"
                  />
                ) : (
                  <span className="text-xs text-slate-400">{t.adminNoQrText}</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={busy || !autoGeneratedLinkQr}
                  onClick={handleGenerateLinkBarcode}
                  className="btn-grad-success py-1.5 text-xs disabled:opacity-45"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{t.adminQrGenerateSaveBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={!effectiveBarcodePreview}
                  onClick={handleDownloadBarcode}
                  className="btn-grad-info py-1.5 text-xs disabled:opacity-45"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.adminQrDownloadPngBtn}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Col 2: Showcase Carousel Images (0 / 10) */}
          <div className="hotel-subtle-box p-3.5 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">{t.adminCarouselImagesTitle}</h6>
                <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
                  {appState.carouselImages.length} / 10
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-3 max-h-[240px] overflow-y-auto">
                {appState.carouselImages.length === 0 ? (
                  <div className="col-span-2 py-8 text-center text-xs text-[var(--theme-text-muted)]">
                    {t.adminNoCarouselImages}
                  </div>
                ) : (
                  appState.carouselImages.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative h-20 rounded-lg overflow-hidden border border-[var(--theme-border-soft)] bg-slate-900"
                    >
                      <img src={src} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteCarouselImage(idx)}
                        className="absolute top-1 end-1 w-5 h-5 rounded-full bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center cursor-pointer"
                        aria-label={t.adminDeletePhotoAria}
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div>
              <input
                ref={carouselFileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleCarouselFilesSelected}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => carouselFileRef.current?.click()}
                className="btn-grad-success w-full py-2 text-xs"
              >
                {t.adminAddPhotosBtn}
              </button>
            </div>
          </div>

          {/* Col 3: Showcase Phrases (0 / 10) */}
          <div className="hotel-subtle-box p-3.5 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">{t.adminCarouselTextsTitle}</h6>
                <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
                  {appState.carouselTexts.length} / 10
                </span>
              </div>
              <div className="flex gap-1.5 mb-2">
                <input
                  type="text"
                  maxLength={160}
                  value={newCarouselText}
                  onChange={(e) => setNewCarouselText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCarouselText();
                    }
                  }}
                  placeholder={t.adminAddPhrasePh}
                  className="hotel-input flex-1 px-2.5 py-1.5 text-xs font-bold"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAddCarouselText}
                  className="btn-grad-info px-3 py-1.5 text-sm"
                >
                  +
                </button>
              </div>
              <div className="space-y-1.5 mb-2 max-h-[200px] overflow-y-auto">
                {editableTexts.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[var(--theme-text-muted)]">
                    {t.adminNoPhrases}
                  </div>
                ) : (
                  editableTexts.map((txt, idx) => (
                    <div key={idx} className="flex items-center gap-1">
                      <input
                        type="text"
                        value={txt}
                        onChange={(e) => {
                          const next = [...editableTexts];
                          next[idx] = e.target.value;
                          setEditableTexts(next);
                        }}
                        className="hotel-input flex-1 px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveCarouselTextAt(idx)}
                        className="btn-grad-success px-2 py-1 text-xs rounded-lg"
                        title={t.save}
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteCarouselText(idx)}
                        className="btn-grad-danger px-2 py-1 text-xs rounded-lg"
                        title={t.delete}
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="text-[11px] text-[var(--theme-text-muted)] text-center">
              {t.adminPhrasesAutoHint}
            </div>
          </div>

          {/* Col 4: Room Photos (0 / 5) */}
          <div className="hotel-subtle-box p-3.5 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">{t.adminRoomPhotosTitle}</h6>
                <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
                  {selectedMediaRoom?.images?.length || 0} / 5
                </span>
              </div>
              <select
                value={selectedMediaRoom?.rowIndex || ''}
                onChange={(e) => setMediaRoomRowIndex(Number(e.target.value))}
                className="hotel-select w-full px-2.5 py-1.5 text-xs font-bold mb-2"
              >
                {appState.rooms.length === 0 ? (
                  <option value="">{t.adminNoRoomsOption}</option>
                ) : (
                  appState.rooms.map((rm) => (
                    <option key={rm.rowIndex} value={rm.rowIndex}>
                      {t.publicRoomUnit} {rm.number} — {trType(rm.type)}
                    </option>
                  ))
                )}
              </select>

              <div className="grid grid-cols-3 gap-1.5 mb-3 max-h-[190px] overflow-y-auto">
                {!selectedMediaRoom || (selectedMediaRoom.images || []).length === 0 ? (
                  <div className="col-span-3 py-8 text-center text-xs text-[var(--theme-text-muted)]">
                    {t.adminNoRoomPhotos}
                  </div>
                ) : (
                  selectedMediaRoom.images.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative h-16 rounded-lg overflow-hidden border border-[var(--theme-border-soft)] bg-slate-900"
                    >
                      <img src={src} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteRoomPhoto(idx)}
                        className="absolute top-0.5 end-0.5 w-5 h-5 rounded-full bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center cursor-pointer"
                        aria-label={t.adminDeletePhotoAria}
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div>
              <input
                ref={roomPhotosFileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleRoomPhotosSelected}
              />
              <button
                type="button"
                disabled={busy || !selectedMediaRoom}
                onClick={() => roomPhotosFileRef.current?.click()}
                className="btn-grad-warning w-full py-2 text-xs disabled:opacity-45"
              >
                {t.adminAddPhotosBtn}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Row 3: Hotel Map Location (Col 5) & Contact Details (Col 7) */}
      <section className="card-custom p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Map Location */}
          <div className="lg:col-span-5 hotel-subtle-box p-4 flex flex-col justify-between gap-2">
            <div>
              <div className="flex justify-between items-center pb-2.5 mb-3 border-b border-[var(--theme-border-soft)]">
                <h5 className="font-bold text-[var(--theme-accent-primary)] text-sm mb-0 inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4" />
                  <span>{t.adminLocationTitle}</span>
                </h5>
                <span
                  className={`text-[11px] font-bold ${
                    appState.hotelMapUrl
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--theme-text-muted)]'
                  }`}
                >
                  {appState.hotelMapUrl ? t.adminLocationPinned : t.adminLocationUnpinned}
                </span>
              </div>

              <div className="flex items-center gap-2 mb-2">
                <input
                  type="text"
                  dir="ltr"
                  value={hotelMapUrl}
                  onChange={(e) => setHotelMapUrl(e.target.value)}
                  placeholder={t.adminMapUrlPh}
                  className="hotel-input flex-1 px-3 py-2 text-xs font-mono-nums"
                />
                {liveLocationQrPreview && (
                  <div
                    className="border border-slate-300 rounded-lg bg-white p-1 shrink-0"
                    title={t.printLocationLabel}
                  >
                    <img
                      src={liveLocationQrPreview}
                      alt={t.printLocationQrAlt}
                      className="w-[46px] h-[46px] object-contain block"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-2 flex-wrap mt-1">
              <button
                type="button"
                onClick={handleDetectCurrentGps}
                className="btn-grad-info px-3 py-2 text-xs"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{t.adminMyGpsBtn}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveLocation}
                className="btn-grad-primary flex-1 px-3 py-2 text-xs"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>{t.adminPinLocationBtn}</span>
              </button>
              {effectiveMapLink && (
                <a
                  href={effectiveMapLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-grad-secondary px-3 py-2 text-xs no-underline"
                >
                  {t.open}
                </a>
              )}
            </div>
          </div>

          {/* Contact Details */}
          <div className="lg:col-span-7 hotel-subtle-box p-4">
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[var(--theme-border-soft)]">
              <h5 className="font-bold text-[var(--theme-accent-primary)] text-sm mb-0 inline-flex items-center gap-1.5">
                <Phone className="w-4 h-4" />
                <span>{t.adminContactTitle}</span>
              </h5>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-sm">
              <div className="md:col-span-4">
                <label className="block text-xs font-bold mb-1">{t.setupHotelName}</label>
                <input
                  type="text"
                  value={hotelName}
                  onChange={(e) => setHotelName(e.target.value)}
                  placeholder={t.setupHotelNamePh}
                  className="hotel-input w-full px-3 py-1.5 text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-bold mb-1">{t.adminAddressLabel}</label>
                <input
                  type="text"
                  value={hotelAddress}
                  onChange={(e) => setHotelAddress(e.target.value)}
                  placeholder={t.setupAddressPh}
                  className="hotel-input w-full px-3 py-1.5 text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-bold mb-1">{t.setupEmail}</label>
                <input
                  type="email"
                  dir="ltr"
                  value={hotelEmail}
                  onChange={(e) => setHotelEmail(e.target.value)}
                  placeholder="info@hotel.com"
                  className="hotel-input w-full px-3 py-1.5 text-xs"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold mb-1">{t.setupPhone1}</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={hotelPhone1}
                  onChange={(e) => setHotelPhone1(e.target.value)}
                  placeholder="0750..."
                  className="hotel-input w-full px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold mb-1">{t.setupPhone2}</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={hotelPhone2}
                  onChange={(e) => setHotelPhone2(e.target.value)}
                  placeholder="0770..."
                  className="hotel-input w-full px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold mb-1">{t.setupPhone3}</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={hotelPhone3}
                  onChange={(e) => setHotelPhone3(e.target.value)}
                  placeholder="0780..."
                  className="hotel-input w-full px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold mb-1">{t.setupWhatsappInternal}</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={hotelPhone}
                  onChange={(e) => setHotelPhone(e.target.value)}
                  placeholder="00964..."
                  className="hotel-input w-full px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div className="md:col-span-12 mt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveContact}
                  className="btn-grad-success w-full py-2 text-xs"
                >
                  {t.save}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Paired Strip: Dedicated Hotel Link & License / Activation Period with Eye Toggle */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Card 1: Dedicated Unique Hotel Link */}
        <section className="card-custom p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h6 className="font-extrabold text-sm text-[var(--theme-accent-primary)] mb-0 inline-flex items-center gap-2">
              <Link2 className="w-4 h-4 shrink-0" />
              <span>{t.adminUniqueLinkTitle}</span>
            </h6>
            <button
              type="button"
              onClick={() => setShowHotelLinkCard((v) => !v)}
              aria-expanded={showHotelLinkCard}
              aria-label={showHotelLinkCard ? t.adminHideDetails : t.adminShowDetails}
              title={showHotelLinkCard ? t.adminHideDetails : t.adminShowDetails}
              className="w-9 h-9 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] hover:border-blue-500/60 inline-flex items-center justify-center cursor-pointer transition shrink-0"
            >
              {showHotelLinkCard ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {showHotelLinkCard && (
            <div className="pt-3.5 mt-3.5 border-t border-[var(--theme-border-soft)] space-y-3">
              <input
                type="text"
                readOnly
                dir="ltr"
                value={hotelUniqueUrl}
                onClick={(e) => e.currentTarget.select()}
                className="hotel-input w-full px-3 py-2 text-xs font-mono-nums"
                aria-label={t.adminUniqueLinkAria}
              />
              <button
                type="button"
                onClick={handleCopyHotelLink}
                className="btn-grad-primary w-full py-2 px-3 text-xs whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>{t.adminCopyLinkBtn}</span>
              </button>
            </div>
          )}
        </section>

        {/* Card 2: Activation Period & License Expiry */}
        <section className="card-custom p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h6 className="font-extrabold text-sm text-[var(--theme-accent-primary)] mb-0 inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t.adminActivationTitle}</span>
            </h6>
            <button
              type="button"
              onClick={() => setShowActivationCard((v) => !v)}
              aria-expanded={showActivationCard}
              aria-label={showActivationCard ? t.adminHideDetails : t.adminShowDetails}
              title={showActivationCard ? t.adminHideDetails : t.adminShowDetails}
              className="w-9 h-9 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] hover:border-blue-500/60 inline-flex items-center justify-center cursor-pointer transition shrink-0"
            >
              {showActivationCard ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {showActivationCard && (
            <div className="pt-3.5 mt-3.5 border-t border-[var(--theme-border-soft)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-[var(--theme-heading)] truncate">
                  {appState.hotelName || t.adminControlFallback}
                </div>
                <HotelIconImg
                  brand={brand}
                  alt={appState.hotelName || t.adminControlFallback}
                  className="w-6 h-6 rounded-md object-cover shrink-0"
                />
              </div>
              <div className="hotel-subtle-box px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap">
                <span className={`inline-flex items-center gap-2 text-xs font-extrabold ${licenseTextClass}`}>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${licenseDotClass}`} />
                  <span className="tabular-nums">{licenseStatusText}</span>
                </span>
                {licenseRemainingDays !== null && (
                  <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
                    {tf('adminRemainingDaysLabel', { days: licenseRemainingDays })}
                  </span>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Edit Employee Modal */}
      {editEmp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setEditEmp(null)}
        >
          <form
            onSubmit={handleSaveEditEmployee}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          >
            <div className="btn-grad-primary rounded-none flex items-center justify-between px-5 py-3.5 text-white font-extrabold text-sm">
              <span>{t.adminEditEmpTitle}</span>
              <button type="button" onClick={() => setEditEmp(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminEmpNameLabel}</label>
                <input
                  type="text"
                  value={editEmp.name}
                  onChange={(e) => setEditEmp({ ...editEmp, name: e.target.value })}
                  className="hotel-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {t.adminEmpSalaryFieldLabel}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={editEmp.salary}
                  onChange={(e) => setEditEmp({ ...editEmp, salary: e.target.value })}
                  placeholder="250000"
                  className="hotel-input w-full px-3.5 py-2 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {t.adminEmpRoleLabel}
                </label>
                <select
                  value={editEmp.accessRole}
                  onChange={(e) =>
                    setEditEmp({
                      ...editEmp,
                      accessRole: e.target.value as EmployeeAccessRole,
                    })
                  }
                  className="hotel-select w-full px-3.5 py-2 text-sm font-bold"
                >
                  <option value="full">{t.roleFull}</option>
                  <option value="reception">{t.roleReception}</option>
                  <option value="housekeeping">{t.roleHousekeeping}</option>
                  <option value="accountant">{t.roleAccountant}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {t.adminEmpKeepPassLabel}
                </label>
                <input
                  type="text"
                  value={editEmp.pass}
                  onChange={(e) => setEditEmp({ ...editEmp, pass: e.target.value })}
                  className="hotel-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div className="flex justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditEmp(null)}
                  className="btn-grad-secondary px-4 min-h-[40px] text-xs"
                >
                  {t.cancel}
                </button>
                <button type="submit" disabled={busy} className="btn-grad-primary px-5 min-h-[40px] text-xs">
                  {t.adminSaveChangesBtn}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Delete Employee Confirm Modal */}
      {deleteEmpTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setDeleteEmpTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl"
          >
            <Trash2 className="w-9 h-9 text-rose-600 mx-auto" />
            <h4 className="font-extrabold text-base">{t.adminDeleteEmpTitle}</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">
              {tf('adminDeleteEmpConfirm', { name: deleteEmpTarget.name })}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteEmpTarget(null)}
                className="btn-grad-secondary min-h-[40px] text-xs"
              >
                {t.undo}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDeleteEmployee}
                className="btn-grad-danger min-h-[40px] text-xs"
              >
                {t.adminConfirmDeleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Room Modal */}
      {editRoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setEditRoom(null)}
        >
          <form
            onSubmit={handleSaveEditRoom}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl text-sm"
          >
            <div className="btn-grad-warning rounded-none flex items-center justify-between px-5 py-3.5 font-extrabold text-sm">
              <span>{t.adminEditRoomTitle}</span>
              <button type="button" onClick={() => setEditRoom(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminColRoomNumber}</label>
                <input
                  type="text"
                  value={editRoom.number}
                  onChange={(e) => setEditRoom({ ...editRoom, number: e.target.value })}
                  className="hotel-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminFloorLabel}</label>
                <input
                  type="text"
                  list="admin-floor-presets"
                  value={editRoom.floor}
                  onChange={(e) => setEditRoom({ ...editRoom, floor: e.target.value })}
                  maxLength={20}
                  placeholder={t.adminFloorCustomPh}
                  className="hotel-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminRoomTypeLabel}</label>
                <select
                  value={editRoom.type}
                  onChange={(e) => setEditRoom({ ...editRoom, type: e.target.value as RoomType })}
                  className="hotel-select w-full px-3 py-2"
                >
                  {ROOM_TYPES.map((rt) => (
                    <option key={rt} value={rt}>
                      {trType(rt)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminBedsLabel}</label>
                <input
                  type="text"
                  value={editRoom.beds}
                  onChange={(e) => setEditRoom({ ...editRoom, beds: e.target.value })}
                  className="hotel-input w-full px-3 py-2 tabular-nums"
                />
              </div>

              <label className="hotel-subtle-box flex items-center gap-2 p-3 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  disabled={editRoom.status === 'مشغولة'}
                  checked={editRoom.isMaintenance}
                  onChange={(e) => setEditRoom({ ...editRoom, isMaintenance: e.target.checked })}
                  className="w-4 h-4 accent-[var(--theme-accent-primary)]"
                />
                <span>
                  {t.adminRoomMaintCheck}{' '}
                  {editRoom.status === 'مشغولة' ? t.adminRoomMaintOccNote : ''}
                </span>
              </label>

              <div className="flex justify-between gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditRoom(null)}
                  className="btn-grad-secondary px-4 min-h-[40px] text-xs"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-grad-warning px-5 min-h-[40px] text-xs"
                >
                  {t.save}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Delete Room Confirm Modal */}
      {deleteRoomTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setDeleteRoomTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          >
            <div className="btn-grad-danger rounded-none flex items-center justify-between px-5 py-3.5 text-white font-extrabold text-sm">
              <span>{t.adminDeleteRoomTitle}</span>
              <button type="button" onClick={() => setDeleteRoomTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <p className="font-bold text-sm mb-1">
                {tf('adminDeleteRoomConfirm', { room: deleteRoomTarget.number })}
              </p>
              <p className="text-xs text-[var(--theme-text-muted)]">
                {t.adminDeleteRoomSub}
              </p>
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmDeleteRoom}
                  className="btn-grad-danger px-5 min-h-[40px] text-xs"
                >
                  {t.delete}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteRoomTarget(null)}
                  className="btn-grad-secondary px-5 min-h-[40px] text-xs"
                >
                  {t.cancel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Add Rooms for a Floor Modal */}
      {showBulkFloorModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowBulkFloorModal(false)}
        >
          <form
            onSubmit={handleBulkAddFloorRooms}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl text-sm"
          >
            <div className="btn-grad-info rounded-none flex items-center justify-between px-5 py-3.5 text-white font-extrabold text-sm">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 shrink-0" />
                <span>{t.adminFloorBulkTitle}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkFloorModal(false)}
                className="cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminFloorLabel}</label>
                <input
                  type="text"
                  list="admin-floor-presets"
                  value={bulkFloor}
                  onChange={(e) => setBulkFloor(e.target.value)}
                  maxLength={20}
                  placeholder={t.adminFloorCustomPh}
                  className="hotel-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminFloorBulkPrefixPh}</label>
                <input
                  type="text"
                  value={bulkPrefix}
                  onChange={(e) => setBulkPrefix(e.target.value.toUpperCase())}
                  maxLength={10}
                  placeholder="R"
                  className="hotel-input w-full px-3 py-2 uppercase"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">{t.adminFloorBulkStartLabel}</label>
                  <input
                    type="number"
                    min={0}
                    value={bulkStart}
                    onChange={(e) => setBulkStart(e.target.value)}
                    className="hotel-input w-full px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.adminFloorBulkEndLabel}</label>
                  <input
                    type="number"
                    min={0}
                    value={bulkEnd}
                    onChange={(e) => setBulkEnd(e.target.value)}
                    className="hotel-input w-full px-3 py-2 tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-bold mb-1">{t.adminRoomTypeLabel}</label>
                  <select
                    value={bulkType}
                    onChange={(e) => setBulkType(e.target.value as RoomType)}
                    className="hotel-select w-full px-3 py-2"
                  >
                    {ROOM_TYPES.map((rt) => (
                      <option key={rt} value={rt}>
                        {trType(rt)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.adminBedsLabel}</label>
                  <input
                    type="text"
                    value={bulkBeds}
                    onChange={(e) => setBulkBeds(e.target.value)}
                    className="hotel-input w-full px-3 py-2 tabular-nums text-center"
                  />
                </div>
              </div>
              <div className="flex justify-between gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBulkFloorModal(false)}
                  className="btn-grad-secondary px-4 min-h-[40px] text-xs"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-grad-info px-5 min-h-[40px] text-xs disabled:opacity-50"
                >
                  {t.adminFloorBulkSubmitBtn}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
      <AdminFirebaseDataModal
        open={showFirebaseData}
        onClose={() => setShowFirebaseData(false)}
        showAlert={showAlert}
      />

      <ExpensesModal
        open={showExpensesModal}
        brand={brand}
        expenses={appState.expenses || []}
        expenseCategories={appState.expenseCategories || []}
        busy={busy}
        onClose={() => setShowExpensesModal(false)}
        onAddExpense={handleAddExpense}
        onUpdateExpense={handleUpdateExpense}
        onDeleteExpense={handleDeleteExpense}
        onPrint={onPrint}
        showAlert={showAlert}
      />

      <VouchersModal
        open={showVouchersModal}
        brand={brand}
        vouchers={appState.vouchers || []}
        employees={appState.employees}
        expenseCategories={appState.expenseCategories || []}
        expenses={appState.expenses || []}
        busy={busy}
        onClose={() => setShowVouchersModal(false)}
        onAddVoucher={handleAddVoucher}
        onDeleteVoucher={handleDeleteVoucher}
        onPrint={onPrint}
        showAlert={showAlert}
      />

      <StaffHrModal
        open={showHrModal}
        brand={brand}
        employees={appState.employees}
        hrEntries={appState.hrEntries || []}
        initialEmployeeName={hrInitialEmpName}
        busy={busy}
        onClose={() => {
          setShowHrModal(false);
          setHrInitialEmpName(undefined);
        }}
        onSaveSalary={handleSaveEmployeeSalary}
        onAddHrEntry={handleAddHrEntry}
        onDeleteHrEntry={handleDeleteHrEntry}
        onPrint={onPrint}
        showAlert={showAlert}
      />

      {/* Dedicated Revenues (+ Integrated Employee Profits Toggle) & Smart Net Profit Modals */}
      {activeReportModal !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-5"
          onClick={() => setActiveReportModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-[20px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          >
            {/* Modal Header */}
            <div
              className={`${
                activeReportModal === 'net_profit' ? 'btn-grad-success' : 'btn-grad-primary'
              } rounded-none flex items-center justify-between gap-2 px-5 py-3.5 text-white`}
            >
              <div className="flex items-center gap-2.5">
                {activeReportModal === 'net_profit' ? (
                  <Calculator className="w-5 h-5 shrink-0" />
                ) : (
                  <BarChart3 className="w-5 h-5 shrink-0" />
                )}
                <div>
                  <h4 className="font-extrabold text-sm sm:text-base mb-0">
                    {activeReportModal === 'net_profit'
                      ? t.hubBtnNetProfit
                      : revSubTab === 'employees'
                        ? t.adminTabEmpProfits
                        : t.hubBtnRevenues}
                  </h4>
                  <p className="text-[11px] text-white/85 mb-0 tabular-nums">
                    {tf('printPeriodLine', { from: repFrom, to: repTo })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveReportModal(null)}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter & View Toolbar */}
            <div className="px-4 sm:px-5 py-3 border-b border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {activeReportModal === 'revenues' ? (
                  <div className="inline-flex rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)] p-1 gap-1">
                    <button
                      type="button"
                      onClick={() => setRevSubTab('revenue')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        revSubTab === 'revenue'
                          ? 'btn-grad-primary text-white shadow-xs'
                          : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)]'
                      }`}
                    >
                      <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.adminTabRevenue}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevSubTab('employees')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        revSubTab === 'employees'
                          ? 'btn-grad-info text-white shadow-xs'
                          : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)]'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.adminTabEmpProfits}</span>
                    </button>
                  </div>
                ) : (
                  <div className="text-xs font-extrabold text-[var(--theme-text-muted)]">
                    {t.chartNetProfitBridgeTitle}
                  </div>
                )}

                <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[130px]">
                  <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                    {t.rmFromDateLabel}
                  </label>
                  <input
                    type="date"
                    value={repFrom}
                    onChange={(e) => setRepFrom(e.target.value)}
                    className="hotel-input w-full px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                  />
                </div>
                <div className="flex-1 min-w-[130px]">
                  <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                    {t.rmToDateLabel}
                  </label>
                  <input
                    type="date"
                    value={repTo}
                    onChange={(e) => setRepTo(e.target.value)}
                    className="hotel-input w-full px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunReport()}
                  className="btn-grad-primary px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{t.search}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetReport}
                  className="btn-grad-undo px-3.5 py-2 text-xs min-h-[36px] whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.back}</span>
                </button>

                {reportData && activeReportModal === 'revenues' && revSubTab === 'revenue' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onPrint({
                          kind: 'checkout_report',
                          lang: docLang,
                          brand,
                          fromDate: repFrom,
                          toDate: repTo,
                          rooms: reportData.rooms,
                          grandTotalCount: reportData.grandTotalCount,
                          grandTotalAmount: reportData.grandTotalAmount,
                          paymentSummary: reportData.paymentSummary,
                          activeAdvanceSummary: reportData.activeAdvanceSummary,
                          activeAdvanceTotal: reportData.activeAdvanceTotal,
                        })
                      }
                      className="btn-grad-secondary px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t.print}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await captureElementToPngAndShare(
                          reportCaptureRef.current,
                          `revenue-${repFrom}-to-${repTo}.png`,
                          appState.hotelPhone,
                          {
                            brand,
                            lang: docLang,
                            logoOnly: true,
                            title: docI18n.t.printCheckoutHeader,
                            subtitle: docI18n.tf('printPeriodLine', {
                              from: repFrom,
                              to: repTo,
                            }),
                            headers: [
                              docI18n.t.adminColRoomShort,
                              docI18n.t.adminColOccShort,
                              docI18n.t.adminColAmtShort,
                            ],
                            rows: reportData.rooms.map((row) => [
                              row.room,
                              String(row.count),
                              `${row.totalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
                            ]),
                            footerRow: [
                              docI18n.t.adminTotalShort,
                              String(reportData.grandTotalCount),
                              `${reportData.grandTotalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
                            ],
                          }
                        );
                        if (!ok) showAlert(t.error, t.errGenericOp, 'error');
                      }}
                      className="btn-grad-success px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{t.adminSharePngBtn}</span>
                    </button>
                  </>
                )}

                {reportData && activeReportModal === 'revenues' && revSubTab === 'employees' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onPrint({
                          kind: 'employee_profits_report',
                          lang: docLang,
                          brand,
                          fromDate: repFrom,
                          toDate: repTo,
                          employees: reportData.employees || [],
                          grandTotalCount: reportData.grandTotalCount,
                          grandTotalAmount: reportData.grandTotalAmount,
                        })
                      }
                      className="btn-grad-secondary px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t.print}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const empList = reportData.employees || [];
                        const totalCash = empList.reduce(
                          (sum, emp) => sum + Number(emp.byPayment?.['نقدي'] || 0),
                          0
                        );
                        const totalOther = Math.max(0, reportData.grandTotalAmount - totalCash);
                        const ok = await captureElementToPngAndShare(
                          employeeReportCaptureRef.current,
                          `employee-profits-${repFrom}-to-${repTo}.png`,
                          appState.hotelPhone,
                          {
                            brand,
                            lang: docLang,
                            logoOnly: true,
                            title: docI18n.t.printEmpProfitsHeader,
                            subtitle: docI18n.tf('printPeriodLine', {
                              from: repFrom,
                              to: repTo,
                            }),
                            summaryBoxes: [
                              {
                                label: docI18n.t.adminActiveStaffKpi,
                                value: String(empList.length),
                              },
                              {
                                label: docI18n.t.adminTotalOpsKpi,
                                value: String(reportData.grandTotalCount),
                              },
                              {
                                label: docI18n.t.adminTotalProfitsKpi,
                                value: `${reportData.grandTotalAmount.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              },
                            ],
                            headers: [
                              '#',
                              docI18n.t.printColEmpName,
                              docI18n.t.printColEmpOps,
                              docI18n.trPayment('نقدي'),
                              docI18n.t.printColEmpOtherPay,
                              docI18n.t.acctEmpSalaryCol,
                              docI18n.t.acctEmpAdvancesCol,
                              docI18n.t.acctEmpLeavesCol,
                              docI18n.t.printColEmpEarned,
                            ],
                            rows: empList.map((emp, idx) => {
                              const cashVal = Number(emp.byPayment?.['نقدي'] || 0);
                              const otherVal = Math.max(0, emp.totalAmount - cashVal);
                              return [
                                String(idx + 1),
                                emp.name,
                                String(emp.count),
                                `${cashVal.toLocaleString()} ${docI18n.t.currencyIqd}`,
                                `${otherVal.toLocaleString()} ${docI18n.t.currencyIqd}`,
                                `${Number(emp.salary || 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
                                `${Number(emp.advancesTotal || 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
                                String(Number(emp.leaveDaysTotal || 0)),
                                `${emp.totalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
                              ];
                            }),
                            footerRow: [
                              docI18n.t.printGrandTotalLabel,
                              String(empList.length),
                              String(reportData.grandTotalCount),
                              `${totalCash.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              `${totalOther.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              `${empList.reduce((s, e) => s + Number(e.salary || 0), 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
                              `${empList.reduce((s, e) => s + Number(e.advancesTotal || 0), 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
                              String(empList.reduce((s, e) => s + Number(e.leaveDaysTotal || 0), 0)),
                              `${reportData.grandTotalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
                            ],
                          }
                        );
                        if (!ok) showAlert(t.error, t.errGenericOp, 'error');
                      }}
                      className="btn-grad-success px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{t.adminSharePngBtn}</span>
                    </button>
                  </>
                )}

                {reportData && activeReportModal === 'net_profit' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const grossRev = Number(reportData.grandTotalAmount || 0);
                        const totExp = Number(reportData.totalExpenses || 0);
                        const totSal = Number(reportData.totalSalaries || 0);
                        const totAdv = Number(reportData.totalAdvances || 0);
                        const totDed = totExp + totSal + totAdv;
                        const pbt = Number(reportData.profitBeforeTax ?? grossRev - totDed);
                        const tPct = Number(reportData.taxPercent ?? appState.taxPercent ?? 0);
                        const tAmt = Number(reportData.taxAmount ?? 0);
                        const netP = Number(reportData.netProfit ?? pbt - tAmt);
                        const margin = grossRev > 0 ? (netP / grossRev) * 100 : 0;
                        onPrint({
                          kind: 'net_profit_report',
                          lang: docLang,
                          brand,
                          fromDate: repFrom,
                          toDate: repTo,
                          grossRevenue: grossRev,
                          activeAdvanceTotal: Number(reportData.activeAdvanceTotal || 0),
                          totalExpenses: totExp,
                          totalSalaries: totSal,
                          totalAdvances: totAdv,
                          totalDeductions: totDed,
                          profitBeforeTax: pbt,
                          taxPercent: tPct,
                          taxAmount: tAmt,
                          netProfit: netP,
                          expensesByCategory: reportData.expensesByCategory || [],
                          employeesCount: (appState.employees || []).length,
                          netMarginPercent: margin,
                        });
                      }}
                      className="btn-grad-secondary px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t.print}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const grossRev = Number(reportData.grandTotalAmount || 0);
                        const totExp = Number(reportData.totalExpenses || 0);
                        const totSal = Number(reportData.totalSalaries || 0);
                        const totAdv = Number(reportData.totalAdvances || 0);
                        const totDed = totExp + totSal + totAdv;
                        const pbt = Number(reportData.profitBeforeTax ?? grossRev - totDed);
                        const tPct = Number(reportData.taxPercent ?? appState.taxPercent ?? 0);
                        const tAmt = Number(reportData.taxAmount ?? 0);
                        const netP = Number(reportData.netProfit ?? pbt - tAmt);
                        const ok = await captureElementToPngAndShare(
                          netProfitCaptureRef.current,
                          `net-profit-${repFrom}-to-${repTo}.png`,
                          appState.hotelPhone,
                          {
                            brand,
                            lang: docLang,
                            logoOnly: true,
                            title: docI18n.t.printNetProfitHeader,
                            subtitle: docI18n.tf('printPeriodLine', {
                              from: repFrom,
                              to: repTo,
                            }),
                            headers: [
                              docI18n.t.acctIncomeStatementTitle,
                              docI18n.t.printColAmount,
                            ],
                            rows: [
                              [
                                docI18n.t.acctGrossRevenue,
                                `+ ${grossRev.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                              [
                                docI18n.t.acctTotalExpenses,
                                `- ${totExp.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                              [
                                docI18n.t.acctTotalSalaries,
                                `- ${totSal.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                              [
                                docI18n.t.acctTotalAdvances,
                                `- ${totAdv.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                              [
                                docI18n.t.acctProfitBeforeTax,
                                `${pbt.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                              [
                                docI18n.tf('acctTaxDeducted', { rate: tPct }),
                                `- ${tAmt.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                            ],
                            footerRow: [
                              docI18n.t.acctFinalNetProfit,
                              `${netP.toLocaleString()} ${docI18n.t.currencyIqd}`,
                            ],
                          }
                        );
                        if (!ok) showAlert(t.error, t.errGenericOp, 'error');
                      }}
                      className="btn-grad-success px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{t.adminSharePngBtn}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <div dir={docI18n.dir} lang={docLang} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {busy && !reportData ? (
                <div className="py-14 text-center text-sm font-bold text-[var(--theme-text-muted)]">
                  {t.auditLoadingMsg}
                </div>
              ) : !reportData ? (
                <div className="py-12 text-center text-sm text-[var(--theme-text-muted)]">
                  {t.adminWarnDateRange}
                </div>
              ) : activeReportModal === 'revenues' && revSubTab === 'revenue' ? (
                <>
                  {reportData.activeAdvanceTotal !== undefined &&
                    reportData.activeAdvanceTotal > 0 && (
                      <div className="p-3 rounded-xl border border-sky-400/50 bg-sky-50 dark:bg-sky-950/30 text-xs font-bold text-sky-800 dark:text-sky-200 tabular-nums">
                        {docI18n.tf('adminAdvancePaymentsLine', {
                          amount: reportData.activeAdvanceTotal.toLocaleString(),
                        })}
                      </div>
                    )}
                  {((reportData.totalLatePenalty || 0) > 0 || (reportData.totalFines || 0) > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(reportData.totalLatePenalty || 0) > 0 && (
                        <div className="flex items-center justify-between p-2.5 px-3 rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 text-xs font-bold text-amber-800 dark:text-amber-200 tabular-nums">
                          <span>{docI18n.t.reportLatePenaltiesLabel}</span>
                          <span>
                            {Number(reportData.totalLatePenalty || 0).toLocaleString()} {docI18n.t.currencyIqd}
                          </span>
                        </div>
                      )}
                      {(reportData.totalFines || 0) > 0 && (
                        <div className="flex items-center justify-between p-2.5 px-3 rounded-xl border border-rose-400/50 bg-rose-50 dark:bg-rose-950/30 text-xs font-bold text-rose-800 dark:text-rose-200 tabular-nums">
                          <span>{docI18n.t.reportFinesLabel}</span>
                          <span>
                            {Number(reportData.totalFines || 0).toLocaleString()} {docI18n.t.currencyIqd}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Vertical Column Charts: Payment Methods & Room Revenues */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <VerticalColumnChart
                      title={docI18n.t.chartPaymentMixTitle}
                      currencySuffix={docI18n.t.currencyIqd}
                      emptyLabel={docI18n.t.expNoExpenses}
                      items={PAYMENT_KEYS.map((k, idx) => ({
                        label: docI18n.trPayment(k),
                        value: Number(reportData.paymentSummary?.[k] || 0),
                        color: CHART_PALETTE[idx % CHART_PALETTE.length],
                      }))}
                    />
                    <VerticalColumnChart
                      title={docI18n.t.chartRevenueByRoomTitle}
                      currencySuffix={docI18n.t.currencyIqd}
                      emptyLabel={docI18n.t.expNoExpenses}
                      items={reportData.rooms
                        .filter((r) => r.totalAmount > 0)
                        .sort((a, b) => b.totalAmount - a.totalAmount)
                        .slice(0, 8)
                        .map((r, idx) => ({
                          label: `${docI18n.t.publicRoomUnit} ${r.room} (${r.count})`,
                          value: Number(r.totalAmount || 0),
                          color: CHART_PALETTE[idx % CHART_PALETTE.length],
                        }))}
                    />
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)]">
                    <table className="w-full text-center text-xs sm:text-sm">
                      <thead className="[background:var(--theme-banner-grad)] text-white">
                        <tr>
                          <th className="py-2.5 px-3">{docI18n.t.adminColRoomNumber}</th>
                          <th className="py-2.5 px-3">{docI18n.t.adminColOccCount}</th>
                          <th className="py-2.5 px-3">{docI18n.t.adminColCollected}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--theme-border-soft)]">
                        {reportData.rooms.map((row) => (
                          <tr key={row.room} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                            <td className="py-2.5 px-3 font-bold">
                              {docI18n.t.publicRoomUnit} {row.room}
                            </td>
                            <td className="py-2.5 px-3 tabular-nums">{row.count}</td>
                            <td className="py-2.5 px-3 tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                              {row.totalAmount.toLocaleString()} {docI18n.t.currencyIqd}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-[var(--theme-surface-light)] border-t-2 border-[var(--theme-border-accent)] font-extrabold">
                        <tr>
                          <td className="py-2.5 px-3">{docI18n.t.printGrandTotalLabel}</td>
                          <td className="py-2.5 px-3 text-[var(--theme-accent-primary)] tabular-nums">
                            {reportData.grandTotalCount}
                          </td>
                          <td className="py-2.5 px-3 text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {reportData.grandTotalAmount.toLocaleString()} {docI18n.t.currencyIqd}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              ) : activeReportModal === 'revenues' && revSubTab === 'employees' ? (
                <>
                  {/* Employee Profits + HR KPI Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                      <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                        {docI18n.t.adminActiveStaffKpi}
                      </div>
                      <div className="text-lg font-extrabold tabular-nums mt-0.5">
                        {(reportData.employees || []).length}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                      <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                        {docI18n.t.adminTotalOpsKpi}
                      </div>
                      <div className="text-lg font-extrabold text-[var(--theme-accent-primary)] tabular-nums mt-0.5">
                        {reportData.grandTotalCount}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30">
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        {docI18n.t.adminTotalProfitsKpi}
                      </div>
                      <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                        {reportData.grandTotalAmount.toLocaleString()} {docI18n.t.currencyIqd}
                      </div>
                    </div>
                  </div>

                  {/* Employee Earnings Performance Vertical Column Chart */}
                  <VerticalColumnChart
                    title={docI18n.t.chartEmpPerformanceTitle}
                    currencySuffix={docI18n.t.currencyIqd}
                    primaryLegend={docI18n.t.printColEmpEarned}
                    secondaryLegend={docI18n.trPayment('نقدي')}
                    emptyLabel={docI18n.t.adminNoEmpProfits}
                    items={(reportData.employees || []).map((emp) => ({
                      label: `${emp.name} (${emp.count})`,
                      value: Number(emp.totalAmount || 0),
                      color: '#2563eb',
                      secondaryValue: Number(emp.byPayment?.['نقدي'] || 0),
                      secondaryColor: '#10b981',
                    }))}
                  />

                  {/* Employee Earnings + Salary/Advances/Leaves Table */}
                  <div className="overflow-x-auto rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)]">
                    <table className="w-full text-center text-xs sm:text-sm">
                      <thead className="[background:var(--theme-banner-grad)] text-white">
                        <tr>
                          <th className="py-2.5 px-2.5 w-10">#</th>
                          <th className="py-2.5 px-2.5">{docI18n.t.printColEmpName}</th>
                          <th className="py-2.5 px-2.5">{docI18n.t.printColEmpOps}</th>
                          <th className="py-2.5 px-2.5">{docI18n.trPayment('نقدي')}</th>
                          <th className="py-2.5 px-2.5">{docI18n.t.printColEmpOtherPay}</th>
                          <th className="py-2.5 px-2.5">{docI18n.t.acctEmpSalaryCol}</th>
                          <th className="py-2.5 px-2.5">{docI18n.t.acctEmpAdvancesCol}</th>
                          <th className="py-2.5 px-2.5">{docI18n.t.acctEmpLeavesCol}</th>
                          <th className="py-2.5 px-2.5">{docI18n.t.printColEmpEarned}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--theme-border-soft)]">
                        {!reportData.employees || reportData.employees.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-[var(--theme-text-muted)]">
                              {docI18n.t.adminNoEmpProfits}
                            </td>
                          </tr>
                        ) : (
                          reportData.employees.map((emp, idx) => {
                            const cashVal = Number(emp.byPayment?.['نقدي'] || 0);
                            const otherVal = Math.max(0, emp.totalAmount - cashVal);
                            return (
                              <tr
                                key={emp.name}
                                className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                              >
                                <td className="py-2.5 px-2.5 tabular-nums text-[var(--theme-text-muted)] font-bold">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 px-2.5 font-extrabold">{emp.name}</td>
                                <td className="py-2.5 px-2.5 tabular-nums font-bold">{emp.count}</td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {cashVal.toLocaleString()} {docI18n.t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {otherVal.toLocaleString()} {docI18n.t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {Number(emp.salary || 0).toLocaleString()} {docI18n.t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums text-amber-600 dark:text-amber-400">
                                  {Number(emp.advancesTotal || 0).toLocaleString()} {docI18n.t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums text-sky-600 dark:text-sky-400">
                                  {Number(emp.leaveDaysTotal || 0)}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums font-extrabold text-emerald-600 dark:text-emerald-400">
                                  {emp.totalAmount.toLocaleString()} {docI18n.t.currencyIqd}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      {reportData.employees && reportData.employees.length > 0 && (
                        <tfoot className="bg-[var(--theme-surface-light)] border-t-2 border-[var(--theme-border-accent)] font-extrabold">
                          {(() => {
                            const totalCash = reportData.employees.reduce(
                              (sum, emp) => sum + Number(emp.byPayment?.['نقدي'] || 0),
                              0
                            );
                            const totalOther = Math.max(0, reportData.grandTotalAmount - totalCash);
                            const totalSal = reportData.employees.reduce(
                              (sum, emp) => sum + Number(emp.salary || 0),
                              0
                            );
                            const totalAdv = reportData.employees.reduce(
                              (sum, emp) => sum + Number(emp.advancesTotal || 0),
                              0
                            );
                            const totalLeaves = reportData.employees.reduce(
                              (sum, emp) => sum + Number(emp.leaveDaysTotal || 0),
                              0
                            );
                            return (
                              <tr>
                                <td colSpan={2} className="py-2.5 px-2.5">
                                  {docI18n.t.printGrandTotalLabel}
                                </td>
                                <td className="py-2.5 px-2.5 text-[var(--theme-accent-primary)] tabular-nums">
                                  {reportData.grandTotalCount}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {totalCash.toLocaleString()} {docI18n.t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {totalOther.toLocaleString()} {docI18n.t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {totalSal.toLocaleString()} {docI18n.t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {totalAdv.toLocaleString()} {docI18n.t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">{totalLeaves}</td>
                                <td className="py-2.5 px-2.5 text-emerald-600 dark:text-emerald-400 tabular-nums">
                                  {reportData.grandTotalAmount.toLocaleString()} {docI18n.t.currencyIqd}
                                </td>
                              </tr>
                            );
                          })()}
                        </tfoot>
                      )}
                    </table>
                  </div>
                </>
              ) : (
                (() => {
                  const grossRev = Number(reportData.grandTotalAmount || 0);
                  const totExp = Number(reportData.totalExpenses || 0);
                  const totSal = Number(reportData.totalSalaries || 0);
                  const totAdv = Number(reportData.totalAdvances || 0);
                  const totDed = totExp + totSal + totAdv;
                  const pbt = Number(reportData.profitBeforeTax ?? grossRev - totDed);
                  const tPct = Number(reportData.taxPercent ?? appState.taxPercent ?? 0);
                  const tAmt = Number(reportData.taxAmount ?? 0);
                  const netP = Number(reportData.netProfit ?? pbt - tAmt);
                  const statusDot =
                    netP > 0 ? 'bg-emerald-500' : netP === 0 ? 'bg-amber-500' : 'bg-rose-500';
                  const statusText =
                    netP > 0
                      ? docI18n.t.acctStatusProfitable
                      : netP === 0
                        ? docI18n.t.acctStatusBreakeven
                        : docI18n.t.acctStatusDeficit;
                  const statusColor =
                    netP > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : netP === 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-rose-600 dark:text-rose-400';

                  return (
                    <div className="space-y-4">
                      {/* Admin Tax Percent Controls + Financial Health Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                        <div className="flex items-center gap-2.5">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${statusDot}`} />
                          <div className={`text-sm font-extrabold ${statusColor}`}>
                            {statusText}
                          </div>
                        </div>

                        <div className="flex items-end gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                              {t.taxRateLabel}
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              value={taxPercentInput}
                              onChange={(e) => setTaxPercentInput(e.target.value)}
                              className="hotel-input w-24 px-2.5 py-1.5 text-center text-xs sm:text-sm font-extrabold tabular-nums"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveTaxPercent()}
                            className="btn-grad-primary px-4 py-2 min-h-[36px] text-xs font-extrabold whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{t.taxSaveBtn}</span>
                          </button>
                        </div>
                      </div>

                      {/* Profit & Deductions Comparison Vertical Chart */}
                      <ProfitBridgeChart
                        title={docI18n.t.chartNetProfitBridgeTitle}
                        currencySuffix={docI18n.t.currencyIqd}
                        bars={[
                          { label: docI18n.t.acctGrossRevenue, value: grossRev, color: '#2563eb' },
                          { label: docI18n.t.acctTotalExpenses, value: totExp, color: '#e11d48' },
                          { label: docI18n.t.acctTotalSalaries, value: totSal, color: '#f97316' },
                          { label: docI18n.t.acctTotalAdvances, value: totAdv, color: '#f59e0b' },
                          { label: docI18n.tf('acctTaxDeducted', { rate: tPct }), value: tAmt, color: '#64748b' },
                          { label: docI18n.t.acctFinalNetProfit, value: netP, color: netP >= 0 ? '#10b981' : '#e11d48' },
                        ]}
                      />

                      {/* Income Statement Table */}
                      <div className="overflow-x-auto rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)]">
                        <div className="px-4 py-2.5 [background:var(--theme-banner-grad)] text-white text-xs font-extrabold">
                          {docI18n.t.acctIncomeStatementTitle}
                        </div>
                        <table className="w-full text-xs sm:text-sm">
                          <tbody className="divide-y divide-[var(--theme-border-soft)]">
                            <tr>
                              <td className="py-2.5 px-4 font-bold">{docI18n.t.acctGrossRevenue}</td>
                              <td className="py-2.5 px-4 text-end font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                + {grossRev.toLocaleString()} {docI18n.t.currencyIqd}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-2.5 px-4 text-[var(--theme-text-muted)] font-semibold">
                                {docI18n.t.acctTotalExpenses}
                              </td>
                              <td className="py-2.5 px-4 text-end font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                                - {totExp.toLocaleString()} {docI18n.t.currencyIqd}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-2.5 px-4 text-[var(--theme-text-muted)] font-semibold">
                                {docI18n.t.acctTotalSalaries} ({(appState.employees || []).length})
                              </td>
                              <td className="py-2.5 px-4 text-end font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                                - {totSal.toLocaleString()} {docI18n.t.currencyIqd}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-2.5 px-4 text-[var(--theme-text-muted)] font-semibold">
                                {docI18n.t.acctTotalAdvances}
                              </td>
                              <td className="py-2.5 px-4 text-end font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                                - {totAdv.toLocaleString()} {docI18n.t.currencyIqd}
                              </td>
                            </tr>
                            <tr className="bg-[var(--theme-surface-light)] font-extrabold">
                              <td className="py-2.5 px-4">{docI18n.t.acctProfitBeforeTax}</td>
                              <td className="py-2.5 px-4 text-end tabular-nums">
                                {pbt.toLocaleString()} {docI18n.t.currencyIqd}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-2.5 px-4 font-semibold text-amber-700 dark:text-amber-300">
                                {docI18n.tf('acctTaxDeducted', { rate: tPct })}
                              </td>
                              <td className="py-2.5 px-4 text-end font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                                - {tAmt.toLocaleString()} {docI18n.t.currencyIqd}
                              </td>
                            </tr>
                            <tr className="[background:var(--theme-banner-grad)] text-white font-extrabold text-sm">
                              <td className="py-3 px-4">{docI18n.t.acctFinalNetProfit}</td>
                              <td className="py-3 px-4 text-end tabular-nums">
                                {netP.toLocaleString()} {docI18n.t.currencyIqd}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        </div>
      )}

      {/* Off-screen PNG capture templates for Revenue, Employee Profits & Net Profit Reports (with Vector Charts) */}
      {reportData && (
        <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
          <div ref={reportCaptureRef} dir={docI18n.dir} lang={docLang} className="report-capture-card space-y-3">
            <UnifiedPrintHeader
              lang={docLang}
              brand={brand}
              title={docI18n.t.printCheckoutHeader}
              subtitle={docI18n.tf('printPeriodLine', { from: repFrom, to: repTo })}
              compact
              logoOnly
            />
            <div className="grid grid-cols-2 gap-3">
              <VerticalColumnChart
                printMode
                title={docI18n.t.chartPaymentMixTitle}
                currencySuffix={docI18n.t.currencyIqd}
                emptyLabel={docI18n.t.expNoExpenses}
                items={PAYMENT_KEYS.map((k, idx) => ({
                  label: docI18n.trPayment(k),
                  value: Number(reportData.paymentSummary?.[k] || 0),
                  color: CHART_PALETTE[idx % CHART_PALETTE.length],
                }))}
              />
              <VerticalColumnChart
                printMode
                title={docI18n.t.chartRevenueByRoomTitle}
                currencySuffix={docI18n.t.currencyIqd}
                emptyLabel={docI18n.t.expNoExpenses}
                items={reportData.rooms
                  .filter((r) => r.totalAmount > 0)
                  .sort((a, b) => b.totalAmount - a.totalAmount)
                  .slice(0, 6)
                  .map((r, idx) => ({
                    label: `${docI18n.t.publicRoomUnit} ${r.room}`,
                    value: Number(r.totalAmount || 0),
                    color: CHART_PALETTE[idx % CHART_PALETTE.length],
                  }))}
              />
            </div>
            <table className="w-full border-collapse text-xs text-center">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="p-2 border border-slate-900">
                    {docI18n.t.adminColRoomShort}
                  </th>
                  <th className="p-2 border border-slate-900">
                    {docI18n.t.adminColOccShort}
                  </th>
                  <th className="p-2 border border-slate-900">
                    {docI18n.t.adminColAmtShort}
                  </th>
                </tr>
              </thead>
              <tbody>
                {reportData.rooms.map((row) => (
                  <tr key={row.room}>
                    <td className="p-2 border border-slate-300 font-bold">{row.room}</td>
                    <td className="p-2 border border-slate-300 tabular-nums">{row.count}</td>
                    <td className="p-2 border border-slate-300 tabular-nums">
                      {row.totalAmount.toLocaleString()} {docI18n.t.currencyDinar}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200 font-extrabold">
                  <td className="p-2 border border-slate-400">
                    {docI18n.t.adminTotalShort}
                  </td>
                  <td className="p-2 border border-slate-400 tabular-nums">
                    {reportData.grandTotalCount}
                  </td>
                  <td className="p-2 border border-slate-400 tabular-nums">
                    {reportData.grandTotalAmount.toLocaleString()} {docI18n.t.currencyDinar}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div ref={employeeReportCaptureRef} dir={docI18n.dir} lang={docLang} className="report-capture-card space-y-3">
            <UnifiedPrintHeader
              lang={docLang}
              brand={brand}
              title={docI18n.t.printEmpProfitsHeader}
              subtitle={docI18n.tf('printPeriodLine', { from: repFrom, to: repTo })}
              compact
              logoOnly
            />
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
                <div className="font-bold text-slate-600">{docI18n.t.adminActiveStaffKpi}</div>
                <div className="font-extrabold tabular-nums mt-0.5">
                  {(reportData.employees || []).length}
                </div>
              </div>
              <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
                <div className="font-bold text-slate-600">{docI18n.t.adminTotalOpsKpi}</div>
                <div className="font-extrabold tabular-nums mt-0.5">
                  {reportData.grandTotalCount}
                </div>
              </div>
              <div className="border border-emerald-600 rounded-lg p-2 bg-emerald-50 text-emerald-900">
                <div className="font-bold">{docI18n.t.adminTotalProfitsKpi}</div>
                <div className="font-extrabold tabular-nums mt-0.5">
                  {reportData.grandTotalAmount.toLocaleString()} {docI18n.t.currencyIqd}
                </div>
              </div>
            </div>
            <VerticalColumnChart
              printMode
              title={docI18n.t.chartEmpPerformanceTitle}
              currencySuffix={docI18n.t.currencyIqd}
              primaryLegend={docI18n.t.printColEmpEarned}
              secondaryLegend={docI18n.trPayment('نقدي')}
              emptyLabel={docI18n.t.adminNoEmpProfits}
              items={(reportData.employees || []).map((emp) => ({
                label: emp.name,
                value: Number(emp.totalAmount || 0),
                color: '#2563eb',
                secondaryValue: Number(emp.byPayment?.['نقدي'] || 0),
                secondaryColor: '#10b981',
              }))}
            />
            <table className="w-full border-collapse text-xs text-center">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="p-2 border border-slate-900 w-10">#</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.printColEmpName}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.printColEmpOps}</th>
                  <th className="p-2 border border-slate-900">{docI18n.trPayment('نقدي')}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.printColEmpOtherPay}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.acctEmpSalaryCol}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.acctEmpAdvancesCol}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.acctEmpLeavesCol}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.printColEmpEarned}</th>
                </tr>
              </thead>
              <tbody>
                {(reportData.employees || []).map((emp, idx) => {
                  const cashVal = Number(emp.byPayment?.['نقدي'] || 0);
                  const otherVal = Math.max(0, emp.totalAmount - cashVal);
                  return (
                    <tr key={emp.name}>
                      <td className="p-2 border border-slate-300 tabular-nums font-semibold text-slate-600">
                        {idx + 1}
                      </td>
                      <td className="p-2 border border-slate-300 font-bold">{emp.name}</td>
                      <td className="p-2 border border-slate-300 tabular-nums">{emp.count}</td>
                      <td className="p-2 border border-slate-300 tabular-nums">
                        {cashVal.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-300 tabular-nums">
                        {otherVal.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-300 tabular-nums">
                        {Number(emp.salary || 0).toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-300 tabular-nums">
                        {Number(emp.advancesTotal || 0).toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-300 tabular-nums">
                        {Number(emp.leaveDaysTotal || 0)}
                      </td>
                      <td className="p-2 border border-slate-300 tabular-nums font-extrabold text-emerald-800">
                        {emp.totalAmount.toLocaleString()} {docI18n.t.currencyDinar}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                {(() => {
                  const empList = reportData.employees || [];
                  const totalCash = empList.reduce(
                    (sum, emp) => sum + Number(emp.byPayment?.['نقدي'] || 0),
                    0
                  );
                  const totalOther = Math.max(0, reportData.grandTotalAmount - totalCash);
                  const totalSal = empList.reduce((sum, emp) => sum + Number(emp.salary || 0), 0);
                  const totalAdv = empList.reduce(
                    (sum, emp) => sum + Number(emp.advancesTotal || 0),
                    0
                  );
                  const totalLeaves = empList.reduce(
                    (sum, emp) => sum + Number(emp.leaveDaysTotal || 0),
                    0
                  );
                  return (
                    <tr className="bg-slate-200 font-extrabold">
                      <td colSpan={2} className="p-2 border border-slate-400">
                        {docI18n.t.printGrandTotalLabel}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">
                        {reportData.grandTotalCount}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">
                        {totalCash.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">
                        {totalOther.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">
                        {totalSal.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">
                        {totalAdv.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">{totalLeaves}</td>
                      <td className="p-2 border border-slate-400 tabular-nums text-emerald-900">
                        {reportData.grandTotalAmount.toLocaleString()} {docI18n.t.currencyDinar}
                      </td>
                    </tr>
                  );
                })()}
              </tfoot>
            </table>
          </div>

          <div ref={netProfitCaptureRef} dir={docI18n.dir} lang={docLang} className="report-capture-card space-y-3">
            <UnifiedPrintHeader
              lang={docLang}
              brand={brand}
              title={docI18n.t.printNetProfitHeader}
              subtitle={docI18n.tf('printPeriodLine', { from: repFrom, to: repTo })}
              compact
              logoOnly
            />
            {(() => {
              const grossRev = Number(reportData.grandTotalAmount || 0);
              const totExp = Number(reportData.totalExpenses || 0);
              const totSal = Number(reportData.totalSalaries || 0);
              const totAdv = Number(reportData.totalAdvances || 0);
              const totDed = totExp + totSal + totAdv;
              const pbt = Number(reportData.profitBeforeTax ?? grossRev - totDed);
              const tPct = Number(reportData.taxPercent ?? appState.taxPercent ?? 0);
              const tAmt = Number(reportData.taxAmount ?? 0);
              const netP = Number(reportData.netProfit ?? pbt - tAmt);
              return (
                <>
                  <ProfitBridgeChart
                    printMode
                    title={docI18n.t.chartNetProfitBridgeTitle}
                    currencySuffix={docI18n.t.currencyIqd}
                    bars={[
                      { label: docI18n.t.acctGrossRevenue, value: grossRev, color: '#2563eb' },
                      { label: docI18n.t.acctTotalExpenses, value: totExp, color: '#e11d48' },
                      { label: docI18n.t.acctTotalSalaries, value: totSal, color: '#f97316' },
                      { label: docI18n.t.acctTotalAdvances, value: totAdv, color: '#f59e0b' },
                      { label: docI18n.tf('acctTaxDeducted', { rate: tPct }), value: tAmt, color: '#64748b' },
                      { label: docI18n.t.acctFinalNetProfit, value: netP, color: netP >= 0 ? '#10b981' : '#e11d48' },
                    ]}
                  />
                  <table className="w-full border-collapse text-xs">
                    <tbody>
                      <tr className="bg-slate-50">
                        <td className="p-2 border border-slate-300 font-bold">
                          {docI18n.t.acctGrossRevenue}
                        </td>
                        <td className="p-2 border border-slate-300 text-end font-extrabold text-emerald-800 tabular-nums">
                          + {grossRev.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2 border border-slate-300 font-semibold">
                          {docI18n.t.acctTotalExpenses}
                        </td>
                        <td className="p-2 border border-slate-300 text-end font-bold text-rose-700 tabular-nums">
                          - {totExp.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2 border border-slate-300 font-semibold">
                          {docI18n.t.acctTotalSalaries}
                        </td>
                        <td className="p-2 border border-slate-300 text-end font-bold text-rose-700 tabular-nums">
                          - {totSal.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2 border border-slate-300 font-semibold">
                          {docI18n.t.acctTotalAdvances}
                        </td>
                        <td className="p-2 border border-slate-300 text-end font-bold text-rose-700 tabular-nums">
                          - {totAdv.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr className="bg-slate-100 font-extrabold">
                        <td className="p-2 border border-slate-400">
                          {docI18n.t.acctProfitBeforeTax}
                        </td>
                        <td className="p-2 border border-slate-400 text-end tabular-nums">
                          {pbt.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2 border border-slate-300 font-semibold text-amber-800">
                          {docI18n.tf('acctTaxDeducted', { rate: tPct })}
                        </td>
                        <td className="p-2 border border-slate-300 text-end font-bold text-amber-800 tabular-nums">
                          - {tAmt.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr className="bg-slate-900 text-white font-extrabold text-sm">
                        <td className="p-2.5 border border-slate-900">
                          {docI18n.t.acctFinalNetProfit}
                        </td>
                        <td className="p-2.5 border border-slate-900 text-end tabular-nums">
                          {netP.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
