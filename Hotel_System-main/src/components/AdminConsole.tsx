import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  LayoutGrid,
  Link2,
  MapPin,
  Phone,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
import {
  captureElementToPngAndShare,
  fileToBase64,
  generateQrPngDataUrl,
  getEffectiveLogoSrc,
  isSafeHttpUrl,
  normalizeBedsFormula,
  normalizeMapUrl,
  PROGRAM_ICON_URL,
  SoundFX,
} from '../lib/utils';
import type {
  AppStateResponse,
  CheckoutReportResponse,
  HotelBrandInfo,
  RoomData,
  RoomType,
} from '../types';
import { AdminFirebaseDataModal } from './AdminFirebaseDataModal';
import { type PrintPayload, UnifiedPrintHeader } from './PrintSheet';
import {
  DocumentLangSelector,
  HotelLogo,
  ProgramIconImg,
} from './ShellComponents';

interface Props {
  appState: AppStateResponse;
  onStateUpdated: (next: AppStateResponse) => void;
  onGoToDashboard: () => void;
  onPrint: (payload: PrintPayload) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

interface EmployeeProfitRow {
  employeeName: string;
  operationsCount: number;
  totalAmount: number;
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
}) => {
  const { t, tf, lang, trStatus, trType, trPayment, trError } = useI18n();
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
  } | null>(null);
  const [deleteEmpTarget, setDeleteEmpTarget] = useState<{ idx: number; name: string } | null>(
    null
  );
  const [currAdminPass, setCurrAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');

  // Employee Profits Report
  const [showEmpProfits, setShowEmpProfits] = useState(false);
  const [empRepFrom, setEmpRepFrom] = useState(firstDayOfMonthIso());
  const [empRepTo, setEmpRepTo] = useState(todayIso());
  const [empProfitsRows, setEmpProfitsRows] = useState<EmployeeProfitRow[] | null>(null);
  const empProfitsCaptureRef = useRef<HTMLDivElement>(null);

  // Inline Revenue Report (matching #checkoutReportSection in Index.html)
  const [showRevenueReport, setShowRevenueReport] = useState(false);
  const [repFrom, setRepFrom] = useState(firstDayOfMonthIso());
  const [repTo, setRepTo] = useState(todayIso());
  const [reportData, setReportData] = useState<CheckoutReportResponse | null>(null);
  const reportCaptureRef = useRef<HTMLDivElement>(null);

  // Rooms
  const [roomNumber, setRoomNumber] = useState('');
  const [roomType, setRoomType] = useState<RoomType>('مفردة');
  const [roomBeds, setRoomBeds] = useState('1');
  const [editRoom, setEditRoom] = useState<{
    rowIndex: number;
    number: string;
    type: RoomType;
    beds: string;
    status: string;
    isMaintenance: boolean;
    images: string[];
  } | null>(null);
  const [deleteRoomTarget, setDeleteRoomTarget] = useState<RoomData | null>(null);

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

  /* ==================== Staff Handlers ==================== */
  const handleAddEmployee = async () => {
    if (!empName.trim() || !empPass.trim()) {
      return showAlert(t.notice, t.adminWarnEmpFields, 'warn');
    }
    setBusy(true);
    try {
      const next = await api.addEmployee(empName.trim(), empPass.trim());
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

  const handleSaveEditEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editEmp || !editEmp.name.trim()) {
      return showAlert(t.notice, t.adminWarnEmpName, 'warn');
    }
    setBusy(true);
    try {
      const next = await api.updateEmployee(
        editEmp.idx,
        editEmp.originalName,
        editEmp.name.trim(),
        editEmp.pass.trim()
      );
      SoundFX.playOperation();
      setEditEmp(null);
      onStateUpdated(next);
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

  /* ==================== Employee Profits Report ==================== */
  const handleRunEmployeeProfits = async () => {
    if (!empRepFrom || !empRepTo) {
      return showAlert(t.notice, t.adminWarnDateRange, 'warn');
    }
    setBusy(true);
    try {
      const fbData = await api.getAdminFirebaseData();
      const mapByEmp = new Map<string, EmployeeProfitRow>();
      const canonicalByLower = new Map<string, string>();

      appState.employees.forEach((emp) => {
        const cleanName = emp.name.trim();
        if (!cleanName) return;
        canonicalByLower.set(cleanName.toLowerCase(), cleanName);
        mapByEmp.set(cleanName, {
          employeeName: cleanName,
          operationsCount: 0,
          totalAmount: 0,
        });
      });

      const extractActorName = (raw: string): string => {
        const trimmed = String(raw || '').trim();
        if (!trimmed) return '';
        const lastStep = trimmed.includes('➔')
          ? trimmed.split('➔').map((s) => s.trim()).filter(Boolean).pop() || ''
          : trimmed;
        const parenIdx = lastStep.indexOf('(');
        return (parenIdx > 0 ? lastStep.slice(0, parenIdx) : lastStep).trim();
      };

      const fromMs = new Date(`${empRepFrom}T00:00:00`).getTime();
      const toMs = new Date(`${empRepTo}T23:59:59.999`).getTime();

      (fbData.archive || []).forEach((item) => {
        const rawActor = extractActorName(item.checkedOutBy) || extractActorName(item.lastModifiedBy);
        if (!rawActor) return;
        const lowerActor = rawActor.toLowerCase();
        if (lowerActor === 'admin' || rawActor === 'النظام') return;

        const dateCandidate = String(
          item.checkoutDay || item.toDate || item.fromDate || ''
        ).slice(0, 10);
        if (dateCandidate && /^\d{4}-\d{2}-\d{2}$/.test(dateCandidate)) {
          const itemMs = new Date(`${dateCandidate}T12:00:00`).getTime();
          if (!Number.isNaN(itemMs) && (itemMs < fromMs || itemMs > toMs)) {
            return;
          }
        }

        const amt =
          typeof item.paidAmount === 'number'
            ? item.paidAmount
            : typeof item.totalAmount === 'number'
              ? item.totalAmount
              : 0;

        const canonicalName = canonicalByLower.get(lowerActor) || rawActor;
        const existing = mapByEmp.get(canonicalName) || {
          employeeName: canonicalName,
          operationsCount: 0,
          totalAmount: 0,
        };
        existing.operationsCount += 1;
        existing.totalAmount += amt;
        mapByEmp.set(canonicalName, existing);
      });

      setEmpProfitsRows(Array.from(mapByEmp.values()));
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const empProfitsTotals = useMemo(() => {
    if (!empProfitsRows) return { count: 0, amount: 0 };
    return empProfitsRows.reduce(
      (acc, r) => ({
        count: acc.count + r.operationsCount,
        amount: acc.amount + r.totalAmount,
      }),
      { count: 0, amount: 0 }
    );
  }, [empProfitsRows]);

  /* ==================== Room Handlers ==================== */
  const handleAddRoom = async () => {
    if (!roomNumber.trim()) return showAlert(t.notice, t.adminWarnRoomNum, 'warn');
    setBusy(true);
    try {
      const next = await api.addRoom(
        roomNumber.trim().toUpperCase(),
        roomType,
        normalizeBedsFormula(roomBeds, '1'),
        []
      );
      SoundFX.playOperation();
      setRoomNumber('');
      setRoomBeds('1');
      onStateUpdated(next);
      showAlert(t.added, t.adminRoomAddedMsg, 'success');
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
        editRoom.status === 'مشغولة' ? undefined : editRoom.isMaintenance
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

  /* ==================== Inline Revenue Report ==================== */
  const handleRunReport = async () => {
    if (!repFrom || !repTo) return showAlert(t.notice, t.adminWarnDateRange, 'warn');
    setBusy(true);
    try {
      const res = await api.getCheckoutReportByRoom(repFrom, repTo);
      setReportData(res);
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResetReport = () => {
    setReportData(null);
    setShowRevenueReport(false);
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

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-5 text-start">
      {/* Top Bar */}
      <div className="admin-top-bar w-full flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--theme-border-soft)] text-start">
        <div className="flex items-center gap-2.5 text-start me-auto">
          <div className="text-start">
            <h4 className="text-xl font-extrabold mb-0.5 text-start">{t.adminHeaderTitle}</h4>
            <div className="text-xs font-semibold text-[var(--theme-text-muted)] text-start">
              {appState.hotelName || t.adminControlFallback}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setShowFirebaseData(true)}
            className="btn-grad-info px-4 py-2 min-h-[40px] text-xs whitespace-nowrap"
          >
            <Database className="w-4 h-4" />
            <span>{t.adminFirebaseDataBtn}</span>
          </button>
          <button
            type="button"
            onClick={onGoToDashboard}
            className="btn-grad-success px-4 py-2 min-h-[40px] text-xs whitespace-nowrap"
          >
            <LayoutGrid className="w-4 h-4" />
            <span>{t.adminBackToRoomsBtn}</span>
          </button>
        </div>
      </div>

      {/* Row 1: Employees & Rooms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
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

            <div className="divide-y divide-[var(--theme-border-soft)] mb-4">
              {appState.employees.length === 0 ? (
                <div className="py-3 text-center text-xs text-[var(--theme-text-muted)]">
                  {t.adminNoEmployees}
                </div>
              ) : (
                appState.employees.map((emp, idx) => (
                  <div key={emp.name} className="flex items-center justify-between py-2.5 gap-2 text-sm">
                    <span className="font-bold">{emp.name}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setEditEmp({ idx, originalName: emp.name, name: emp.name, pass: '' })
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
                ))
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

            {/* Employee Profits Report Toggle & Section */}
            <button
              type="button"
              onClick={() => setShowEmpProfits((v) => !v)}
              className="btn-grad-info w-full py-2 text-xs"
            >
              <span>{t.printEmpProfitsHeader}</span>
            </button>

            {showEmpProfits && (
              <div className="mt-2 p-3 rounded-2xl border border-slate-300 dark:border-slate-600 bg-[var(--theme-surface-light)] space-y-3 shadow-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-[var(--theme-text-muted)] mb-1">
                      {t.rmFromDateLabel}
                    </label>
                    <input
                      type="date"
                      value={empRepFrom}
                      onChange={(e) => setEmpRepFrom(e.target.value)}
                      className="hotel-input w-full px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--theme-text-muted)] mb-1">
                      {t.rmToDateLabel}
                    </label>
                    <input
                      type="date"
                      value={empRepTo}
                      onChange={(e) => setEmpRepTo(e.target.value)}
                      className="hotel-input w-full px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                </div>

                <div className="flex flex-nowrap gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRunEmployeeProfits}
                    className="btn-grad-primary flex-1 min-w-0 py-1.5 px-1 text-[11px] whitespace-nowrap"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{t.search}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmpProfitsRows(null);
                      setShowEmpProfits(false);
                    }}
                    className="btn-grad-undo flex-1 min-w-0 py-1.5 px-1 text-[11px] whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.back}</span>
                  </button>
                  {empProfitsRows && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          onPrint({
                            kind: 'employee_profits_report',
                            lang: docLang,
                            brand,
                            fromDate: empRepFrom,
                            toDate: empRepTo,
                            rows: empProfitsRows,
                            grandTotalCount: empProfitsTotals.count,
                            grandTotalAmount: empProfitsTotals.amount,
                          })
                        }
                        className="btn-grad-secondary flex-1 min-w-0 py-1.5 px-1 text-[11px] whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{t.print}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await captureElementToPngAndShare(
                            empProfitsCaptureRef.current,
                            `employee-profits-${empRepFrom}-to-${empRepTo}.png`,
                            appState.hotelPhone,
                            {
                              brand,
                              lang: docLang,
                              logoOnly: true,
                              title: docI18n.t.printEmpProfitsHeader,
                              subtitle: docI18n.tf('printPeriodLine', {
                                from: empRepFrom,
                                to: empRepTo,
                              }),
                              headers: [
                                docI18n.t.printColEmployee,
                                docI18n.t.printColOperations,
                                docI18n.t.printColAmount,
                              ],
                              rows: empProfitsRows.map((row) => [
                                row.employeeName,
                                String(row.operationsCount),
                                `${row.totalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
                              ]),
                              footerRow: [
                                docI18n.t.printGrandTotalLabel,
                                String(empProfitsTotals.count),
                                `${empProfitsTotals.amount.toLocaleString()} ${docI18n.t.currencyDinar}`,
                              ],
                            }
                          );
                          if (!ok) {
                            showAlert(t.error, t.errGenericOp, 'error');
                          }
                        }}
                        className="btn-grad-success flex-1 min-w-0 py-1.5 px-1 text-[11px] whitespace-nowrap"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>{t.share}</span>
                      </button>
                    </>
                  )}
                </div>

                {empProfitsRows && (
                  <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
                )}

                {empProfitsRows && (
                  <>
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--app-surface)]">
                      <table className="w-full text-center text-xs">
                        <thead className="bg-[#0f172a] text-white">
                          <tr>
                            <th className="py-2 px-2">{t.printColEmployee}</th>
                            <th className="py-2 px-2">{t.printColOperations}</th>
                            <th className="py-2 px-2">{t.printColAmount}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--theme-border-soft)]">
                          {empProfitsRows.length === 0 ? (
                            <tr>
                              <td colSpan={3} className="py-4 text-[var(--theme-text-muted)]">
                                {t.adminNoEmployees}
                              </td>
                            </tr>
                          ) : (
                            empProfitsRows.map((row) => (
                              <tr key={row.employeeName}>
                                <td className="py-2 px-2 font-bold">{row.employeeName}</td>
                                <td className="py-2 px-2 tabular-nums">{row.operationsCount}</td>
                                <td className="py-2 px-2 tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                                  {row.totalAmount.toLocaleString()}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                        <tfoot className="bg-slate-100 dark:bg-[#2b2f36] border-t-2 border-[#0f172a] font-extrabold">
                          <tr>
                            <td className="py-2 px-2">{t.printGrandTotalLabel}</td>
                            <td className="py-2 px-2 text-[var(--theme-accent-primary)] text-sm tabular-nums">
                              {empProfitsTotals.count}
                            </td>
                            <td className="py-2 px-2 text-emerald-600 dark:text-emerald-400 text-sm tabular-nums">
                              {empProfitsTotals.amount.toLocaleString()}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* Off-screen PNG capture for Employee Profits */}
                    <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
                      <div ref={empProfitsCaptureRef} dir={docI18n.dir} className="report-capture-card">
                        <UnifiedPrintHeader
                          lang={docLang}
                          brand={brand}
                          title={docI18n.t.printEmpProfitsHeader}
                          subtitle={docI18n.tf('printPeriodLine', { from: empRepFrom, to: empRepTo })}
                          compact
                          logoOnly
                        />
                        <table className="w-full border-collapse text-xs text-center">
                          <thead>
                            <tr className="bg-slate-900 text-white">
                              <th className="p-2 border border-slate-900">{docI18n.t.printColEmployee}</th>
                              <th className="p-2 border border-slate-900">{docI18n.t.printColOperations}</th>
                              <th className="p-2 border border-slate-900">{docI18n.t.printColAmount}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {empProfitsRows.map((row) => (
                              <tr key={row.employeeName}>
                                <td className="p-2 border border-slate-300 font-bold">
                                  {row.employeeName}
                                </td>
                                <td className="p-2 border border-slate-300 tabular-nums">
                                  {row.operationsCount}
                                </td>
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
                                {empProfitsTotals.count}
                              </td>
                              <td className="p-2 border border-slate-400 tabular-nums">
                                {empProfitsTotals.amount.toLocaleString()} {docI18n.t.currencyDinar}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                        <div className="text-center mt-4 pt-2 border-t border-slate-300">
                          <ProgramIconImg className="program-footer-icon mx-auto" />
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowRevenueReport((v) => !v)}
              className="btn-grad-primary w-full py-2 text-xs"
            >
              <span>{t.adminRevenueReportBtn}</span>
            </button>

            {/* Inline Revenue & Cashbox Report (1:1 #checkoutReportSection) */}
            {showRevenueReport && (
              <div className="mt-3 p-3 rounded-2xl border border-slate-300 dark:border-slate-600 bg-[var(--theme-surface-light)] space-y-3 shadow-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-[var(--theme-text-muted)] mb-1">
                      {t.rmFromDateLabel}
                    </label>
                    <input
                      type="date"
                      value={repFrom}
                      onChange={(e) => setRepFrom(e.target.value)}
                      className="hotel-input w-full px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--theme-text-muted)] mb-1">
                      {t.rmToDateLabel}
                    </label>
                    <input
                      type="date"
                      value={repTo}
                      onChange={(e) => setRepTo(e.target.value)}
                      className="hotel-input w-full px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                </div>

                <div className="flex flex-nowrap gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRunReport}
                    className="btn-grad-primary flex-1 min-w-0 py-1.5 px-1 text-[11px] whitespace-nowrap"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{t.search}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetReport}
                    className="btn-grad-undo flex-1 min-w-0 py-1.5 px-1 text-[11px] whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.back}</span>
                  </button>
                  {reportData && (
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
                        className="btn-grad-secondary flex-1 min-w-0 py-1.5 px-1 text-[11px] whitespace-nowrap"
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
                              subtitle: docI18n.tf('printPeriodLine', { from: repFrom, to: repTo }),
                              summaryBoxes: reportData.paymentSummary
                                ? PAYMENT_KEYS.map((k) => ({
                                    label: docI18n.trPayment(k),
                                    value: `${(reportData.paymentSummary?.[k] || 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
                                  }))
                                : undefined,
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
                          if (!ok) {
                            showAlert(t.error, t.errGenericOp, 'error');
                          }
                        }}
                        className="btn-grad-success flex-1 min-w-0 py-1.5 px-1 text-[11px] whitespace-nowrap"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>{t.share}</span>
                      </button>
                    </>
                  )}
                </div>

                {reportData && (
                  <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
                )}

                {reportData && (
                  <>
                    {reportData.paymentSummary && (
                      <div className="p-2 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)] grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center text-[11px]">
                        {PAYMENT_KEYS.map((k) => (
                          <div key={k} className="p-1.5 rounded-lg bg-[var(--theme-surface-light)]">
                            <div className="font-bold text-[var(--theme-text-muted)]">{trPayment(k)}</div>
                            <div className="font-extrabold tabular-nums">
                              {(reportData.paymentSummary?.[k] || 0).toLocaleString()}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {reportData.activeAdvanceTotal !== undefined &&
                      reportData.activeAdvanceTotal > 0 && (
                        <div className="p-2 rounded-xl border border-sky-400/50 bg-sky-50 dark:bg-sky-950/30 text-[11px] font-bold text-sky-800 dark:text-sky-200 tabular-nums">
                          {tf('adminAdvancePaymentsLine', {
                            amount: reportData.activeAdvanceTotal.toLocaleString(),
                          })}
                        </div>
                      )}

                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--app-surface)]">
                      <table className="w-full text-center text-xs">
                        <thead className="bg-[#0f172a] text-white">
                          <tr>
                            <th className="py-2 px-2">{t.adminColRoomNumber}</th>
                            <th className="py-2 px-2">{t.adminColOccCount}</th>
                            <th className="py-2 px-2">{t.adminColCollected}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--theme-border-soft)]">
                          {reportData.rooms.map((row) => (
                            <tr key={row.room}>
                              <td className="py-2 px-2 font-bold">
                                {t.publicRoomUnit} {row.room}
                              </td>
                              <td className="py-2 px-2 tabular-nums">{row.count}</td>
                              <td className="py-2 px-2 tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                                {row.totalAmount.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-slate-100 dark:bg-[#2b2f36] border-t-2 border-[#0f172a] font-extrabold">
                          <tr>
                            <td className="py-2 px-2">{t.printGrandTotalLabel}</td>
                            <td className="py-2 px-2 text-[var(--theme-accent-primary)] text-sm tabular-nums">
                              {reportData.grandTotalCount}
                            </td>
                            <td className="py-2 px-2 text-emerald-600 dark:text-emerald-400 text-sm tabular-nums">
                              {reportData.grandTotalAmount.toLocaleString()}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* Off-screen PNG capture for Revenue Report */}
                    <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
                      <div ref={reportCaptureRef} dir={docI18n.dir} className="report-capture-card">
                        <UnifiedPrintHeader
                          lang={docLang}
                          brand={brand}
                          title={docI18n.t.printCheckoutHeader}
                          subtitle={docI18n.tf('printPeriodLine', { from: repFrom, to: repTo })}
                          compact
                          logoOnly
                        />
                        {reportData.paymentSummary && (
                          <div className="grid grid-cols-6 gap-2 mb-4 text-center text-[11px]">
                            {PAYMENT_KEYS.map((k) => (
                              <div
                                key={k}
                                className="border border-slate-300 rounded-lg p-1.5 bg-slate-50"
                              >
                                <div className="font-bold text-slate-600">{docI18n.trPayment(k)}</div>
                                <div className="font-extrabold tabular-nums">
                                  {(reportData.paymentSummary?.[k] || 0).toLocaleString()}{' '}
                                  {docI18n.t.currencyIqd}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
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
                                <td className="p-2 border border-slate-300 tabular-nums">
                                  {row.count}
                                </td>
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
                        <div className="text-center mt-4 pt-2 border-t border-slate-300">
                          <ProgramIconImg className="program-footer-icon mx-auto" />
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Rooms Card */}
        <section className="card-custom p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[var(--theme-border-soft)]">
            <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-0">
              {t.adminRoomsMgmtTitle}
            </h5>
            <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
              {appState.rooms.length}
            </span>
          </div>
          <div className="grid grid-cols-12 gap-2 mb-3">
            <input
              type="text"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value.toUpperCase())}
              placeholder="R101"
              className="hotel-input col-span-4 px-3 py-2 text-sm uppercase"
            />
            <select
              value={roomType}
              onChange={(e) => setRoomType(e.target.value as RoomType)}
              className="hotel-select col-span-4 px-2 py-2 text-sm"
            >
              {ROOM_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {trType(rt)}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={roomBeds}
              onChange={(e) => setRoomBeds(e.target.value)}
              placeholder={t.adminBedsPlaceholder}
              className="hotel-input col-span-2 px-2 py-2 text-sm text-center tabular-nums"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleAddRoom}
              className="btn-grad-primary col-span-2 min-h-[40px] text-base"
            >
              +
            </button>
          </div>

          <div className="overflow-y-auto max-h-[340px] border border-[var(--theme-border-soft)] rounded-xl">
            <table className="w-full text-center text-xs">
              <thead className="bg-[var(--theme-surface-light)] border-b border-[var(--theme-border-soft)] sticky top-0 font-extrabold">
                <tr>
                  <th className="py-2 px-1.5">{t.adminColNum}</th>
                  <th className="py-2 px-1.5">{t.adminColType}</th>
                  <th className="py-2 px-1.5">{t.adminColBeds}</th>
                  <th className="py-2 px-1.5">{t.adminColStatus}</th>
                  <th className="py-2 px-1.5">{t.adminColAction}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--theme-border-soft)]">
                {appState.rooms.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-[var(--theme-text-muted)]">
                      {t.adminNoRoomsAdded}
                    </td>
                  </tr>
                ) : (
                  appState.rooms.map((rm) => {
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

                    return (
                      <tr key={rm.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors">
                        <td className="py-2 px-1.5 font-extrabold font-mono-nums">{rm.number}</td>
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
                <ProgramIconImg brand={brand} className="w-6 h-6 rounded-md object-contain shrink-0" />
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
                  className="w-4 h-4 accent-slate-700"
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
      <AdminFirebaseDataModal
        open={showFirebaseData}
        onClose={() => setShowFirebaseData(false)}
        showAlert={showAlert}
      />
    </div>
  );
};
