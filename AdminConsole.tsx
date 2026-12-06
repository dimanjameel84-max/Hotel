import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Database,
  LayoutGrid,
  MapPin,
  Phone,
  Printer,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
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
  ColorTheme,
  HotelBrandInfo,
  RoomData,
  RoomType,
} from '../types';
import { AdminFirebaseDataModal } from './AdminFirebaseDataModal';
import { type PrintPayload, UnifiedPrintHeader } from './PrintSheet';
import { HotelLogo, ProgramIconImg, ThemeSwitcherButton } from './ShellComponents';

interface Props {
  appState: AppStateResponse;
  theme: ColorTheme;
  onThemeChange: (t: ColorTheme) => void;
  onStateUpdated: (next: AppStateResponse) => void;
  onGoToDashboard: () => void;
  onPrint: (payload: PrintPayload) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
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
  theme,
  onThemeChange,
  onStateUpdated,
  onGoToDashboard,
  onPrint,
  showAlert,
}) => {
  const [busy, setBusy] = useState(false);
  const [showFirebaseData, setShowFirebaseData] = useState(false);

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
  const barcodeFileRef = useRef<HTMLInputElement>(null);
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
    }),
    [appState]
  );

  const normalizedMapPreviewUrl = useMemo(() => normalizeMapUrl(hotelMapUrl), [hotelMapUrl]);
  const liveLocationQrPreview = useMemo(() => {
    if (!normalizedMapPreviewUrl) return '';
    return generateQrPngDataUrl(normalizedMapPreviewUrl, 160);
  }, [normalizedMapPreviewUrl]);

  /* ==================== Staff Handlers ==================== */
  const handleAddEmployee = async () => {
    if (!empName.trim() || !empPass.trim()) {
      return showAlert('تنبيه', 'أدخل اسم الموظف والرمز السري.', 'warn');
    }
    setBusy(true);
    try {
      const next = await api.addEmployee(empName.trim(), empPass.trim());
      SoundFX.playOperation();
      setEmpName('');
      setEmpPass('');
      onStateUpdated(next);
      showAlert('تمت الإضافة', 'تمت إضافة الموظف بنجاح.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر إضافة الموظف.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editEmp || !editEmp.name.trim()) {
      return showAlert('تنبيه', 'أدخل اسم الموظف.', 'warn');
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
      showAlert('تم التحديث', 'تم تعديل بيانات الموظف بنجاح.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر التعديل.', 'error');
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
      showAlert('تم الحذف', 'تم حذف حساب الموظف بنجاح.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر الحذف.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeAdminPass = async () => {
    if (!currAdminPass.trim() || !newAdminPass.trim()) {
      return showAlert('تنبيه', 'أدخل الرمز الحالي والرمز الجديد.', 'warn');
    }
    setBusy(true);
    try {
      const res = await api.updateAdminCredentials(currAdminPass.trim(), newAdminPass.trim());
      if (res.token) setAuthToken(res.token);
      setCurrAdminPass('');
      setNewAdminPass('');
      SoundFX.playOperation();
      showAlert('تم التحديث', res.message || 'تم تحديث رمز المدير بنجاح.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر تحديث الرمز.', 'error');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== Room Handlers ==================== */
  const handleAddRoom = async () => {
    if (!roomNumber.trim()) return showAlert('تنبيه', 'أدخل رقم الغرفة.', 'warn');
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
      showAlert('تمت الإضافة', 'تمت إضافة الغرفة بنجاح.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر إضافة الغرفة.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRoomMaintenance = async (rm: RoomData) => {
    const isMaint = String(rm.status || '').trim() === 'تحت الصيانة';
    if (String(rm.status || '').trim() === 'مشغولة') {
      return showAlert('غير مسموح', 'لا يمكن تفعيل الصيانة لغرفة مشغولة حالياً.', 'warn');
    }
    setBusy(true);
    try {
      const next = await api.setRoomMaintenance(rm.rowIndex, !isMaint);
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert(
        'تم التحديث',
        !isMaint
          ? `تم وضع الغرفة ${rm.number} تحت الصيانة.`
          : `تم إنهاء الصيانة وإتاحة الغرفة ${rm.number}.`,
        'success'
      );
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر تغيير حالة الصيانة.', 'error');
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
      showAlert('تم التحديث', 'تم تعديل بيانات الغرفة.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر تعديل الغرفة.', 'error');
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
      showAlert('تم الحذف', 'تم حذف الغرفة.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر الحذف.', 'error');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== Inline Revenue Report ==================== */
  const handleRunReport = async () => {
    if (!repFrom || !repTo) return showAlert('تنبيه', 'اختر تاريخ البداية والنهاية.', 'warn');
    setBusy(true);
    try {
      const res = await api.getCheckoutReportByRoom(repFrom, repTo);
      setReportData(res);
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر استخراج التقرير.', 'error');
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
      if (successMsg) showAlert('تم الحفظ', successMsg, 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر حفظ التغييرات.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLogoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const b64 = await fileToBase64(file);
    await persistSettingsPatch({ hotelLogo: b64, removeLogo: false }, 'تم تحديث شعار الفندق بنجاح.');
  };

  const handleRemoveLogo = async () => {
    await persistSettingsPatch(
      { hotelLogo: PROGRAM_ICON_URL, removeLogo: true },
      'تمت استعادة الشعار الافتراضي (C2).'
    );
  };

  const handleBarcodeFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const b64 = await fileToBase64(file);
    await persistSettingsPatch(
      { hotelBarcode: b64, removeBarcode: false },
      'تم حفظ صورة باركود الفندق بنجاح.'
    );
  };

  const handleRemoveBarcode = async () => {
    await persistSettingsPatch({ hotelBarcode: '', removeBarcode: true }, 'تمت إزالة صورة الباركود.');
  };

  const handleCarouselFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const current = [...(appState.carouselImages || [])];
    const remainingSlots = Math.max(0, 10 - current.length);
    if (remainingSlots === 0) {
      return showAlert('الحد الأقصى', 'الحد الأقصى لصور الواجهة هو 10 صور.', 'warn');
    }
    const added = await Promise.all(files.slice(0, remainingSlots).map((f) => fileToBase64(f)));
    await persistSettingsPatch(
      { carouselImages: [...current, ...added].slice(0, 10) },
      'تمت إضافة صور الواجهة بنجاح.'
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
      return showAlert('الحد الأقصى', 'الحد الأقصى لعبارات الواجهة هو 10 عبارات.', 'warn');
    }
    setNewCarouselText('');
    await persistSettingsPatch({ carouselTexts: [...(appState.carouselTexts || []), txt] });
  };

  const handleSaveCarouselTextAt = async (idx: number) => {
    const updated = editableTexts.map((t) => t.trim()).filter(Boolean);
    if (!editableTexts[idx]?.trim()) return;
    await persistSettingsPatch({ carouselTexts: updated }, 'تم تحديث العبارة.');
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
      return showAlert('الحد الأقصى', 'الحد الأقصى لصور الغرفة الواحدة هو 5 صور.', 'warn');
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
      showAlert('تمت الإضافة', `تمت إضافة صور الغرفة ${selectedMediaRoom.number}.`, 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر حفظ صور الغرفة.', 'error');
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
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر حذف الصورة.', 'error');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== Location & Contact ==================== */
  const handleDetectCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return showAlert('تنبيه', 'متصفحك لا يدعم تحديد الموقع الجغرافي.', 'warn');
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setHotelMapUrl(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`);
        showAlert('تم التقاط الموقع', 'تم التقاط إحداثيات GPS — اضغط «تثبيت الموقع» للحفظ.', 'success');
      },
      () => {
        showAlert(
          'تعذر تحديد الموقع',
          'اسمح بصلاحية الموقع في المتصفح أو الصق رابط خرائط Google مباشرة.',
          'warn'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveLocation = async () => {
    const raw = hotelMapUrl.trim();
    if (!raw) {
      await persistSettingsPatch(
        { hotelMapUrl: '', hotelLocationQr: '', clearLocation: true },
        'تمت إزالة موقع الفندق.'
      );
      return;
    }
    const clean = normalizeMapUrl(raw);
    if (!clean) {
      return showAlert(
        'رابط خرائط غير صالح',
        'أدخل رابط https/http صحيح من خرائط Google أو إحداثيات مثل 36.1911,44.0091.',
        'warn'
      );
    }
    const qr = generateQrPngDataUrl(clean, 220);
    await persistSettingsPatch(
      { hotelMapUrl: clean, hotelLocationQr: qr, clearLocation: false },
      'تم تثبيت موقع الفندق وتوليد رمز QR (C4) بنجاح.'
    );
  };

  const handleSaveContact = async () => {
    if (!hotelName.trim()) {
      return showAlert('تنبيه', 'أدخل اسم الفندق.', 'warn');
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
      'تم حفظ بيانات التواصل وبيانات الفندق بنجاح.'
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

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-5">
      {/* Header matching Index.html #adminView */}
      <div className="flex flex-col gap-2">
        <h4 className="text-xl font-extrabold mb-0">إدارة الموظفين والغرف</h4>
        <div className="flex justify-between items-center gap-2 flex-wrap">
          <ThemeSwitcherButton theme={theme} onChange={onThemeChange} />
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowFirebaseData(true)}
              className="btn-grad-info px-4 py-2 min-h-[46px] text-sm"
            >
              <Database className="w-4 h-4" />
              <span>بيانات Firebase والتتبع</span>
            </button>
            <button
              type="button"
              onClick={onGoToDashboard}
              className="btn-grad-success px-4 py-2 min-h-[46px] text-sm"
            >
              <LayoutGrid className="w-4 h-4" />
              <span>لوحة الغرف</span>
            </button>
          </div>
        </div>
      </div>

      {/* Info Banner with Hotel Name + C2 System Icon */}
      <div className="rounded-xl border border-sky-300 dark:border-slate-600 bg-sky-50 dark:bg-[#2b2f36] px-4 py-3 flex justify-between items-center flex-wrap gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--theme-heading)]">
          <span>{appState.hotelName || 'لوحة تحكم الفندق'}</span>
        </div>
        <span className="bg-white dark:bg-[#24272d] border border-slate-200 dark:border-slate-600 px-3 py-1.5 rounded-lg inline-flex items-center justify-center">
          <ProgramIconImg brand={brand} className="program-footer-icon w-6 h-6" />
        </span>
      </div>

      {/* Row 1: Employees (Col 6) & Rooms (Col 6) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Employees Card */}
        <section className="card-custom p-5 flex flex-col justify-between">
          <div>
            <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-3">
              إدارة الموظفين
            </h5>
            <div className="grid grid-cols-12 gap-2 mb-3">
              <input
                type="text"
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="اسم الموظف"
                className="hotel-input col-span-6 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={empPass}
                onChange={(e) => setEmpPass(e.target.value)}
                placeholder="الرمز السري"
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
                  لا يوجد موظفون مضافون حالياً.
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
                        تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteEmpTarget({ idx, name: emp.name })}
                        className="btn-grad-danger px-3 py-1.5 text-xs rounded-lg"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="border-t border-[var(--theme-border-soft)] pt-3 mt-auto space-y-2.5">
            <h6 className="font-bold text-sm mb-2">تغيير رمز المدير (Admin)</h6>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold mb-1">الرمز الحالي</label>
                <input
                  type="password"
                  value={currAdminPass}
                  onChange={(e) => setCurrAdminPass(e.target.value)}
                  placeholder="الرمز الحالي"
                  className="hotel-input w-full px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">الرمز الجديد</label>
                <input
                  type="password"
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  placeholder="الرمز الجديد"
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
              تحديث رمز المدير
            </button>

            <button
              type="button"
              onClick={() => setShowRevenueReport((v) => !v)}
              className="btn-grad-primary w-full py-2 text-xs"
            >
              <span>تقرير الإيرادات والصندوق</span>
            </button>

            {/* Inline Revenue & Cashbox Report (1:1 #checkoutReportSection) */}
            {showRevenueReport && (
              <div className="mt-3 p-3 rounded-2xl border border-slate-300 dark:border-slate-600 bg-[var(--theme-surface-light)] space-y-3 shadow-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-[var(--theme-text-muted)] mb-1">
                      من تاريخ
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
                      إلى تاريخ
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
                    <span>بحث</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetReport}
                    className="btn-grad-undo flex-1 min-w-0 py-1.5 px-1 text-[11px] whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>رجوع</span>
                  </button>
                  {reportData && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          onPrint({
                            kind: 'checkout_report',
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
                        <span>طباعة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          captureElementToPngAndShare(
                            reportCaptureRef.current,
                            `revenue-${repFrom}-to-${repTo}.png`,
                            appState.hotelPhone
                          )
                        }
                        className="btn-grad-success flex-1 min-w-0 py-1.5 px-1 text-[11px] whitespace-nowrap"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>مشاركة</span>
                      </button>
                    </>
                  )}
                </div>

                {reportData && (
                  <>
                    {reportData.paymentSummary && (
                      <div className="p-2 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)] grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center text-[11px]">
                        {PAYMENT_KEYS.map((k) => (
                          <div key={k} className="p-1.5 rounded-lg bg-[var(--theme-surface-light)]">
                            <div className="font-bold text-[var(--theme-text-muted)]">{k}</div>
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
                          الدفعات المستلمة مقدماً للنزلاء المقيمين:{' '}
                          {reportData.activeAdvanceTotal.toLocaleString()} دينار
                        </div>
                      )}

                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--app-surface)]">
                      <table className="w-full text-center text-xs">
                        <thead className="bg-[#0f172a] text-white">
                          <tr>
                            <th className="py-2 px-2">رقم الغرفة</th>
                            <th className="py-2 px-2">عدد الإشغالات</th>
                            <th className="py-2 px-2">المبالغ المستحصلة</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--theme-border-soft)]">
                          {reportData.rooms.map((row) => (
                            <tr key={row.room}>
                              <td className="py-2 px-2 font-bold">غرفة {row.room}</td>
                              <td className="py-2 px-2 tabular-nums">{row.count}</td>
                              <td className="py-2 px-2 tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                                {row.totalAmount.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-slate-100 dark:bg-[#2b2f36] border-t-2 border-[#0f172a] font-extrabold">
                          <tr>
                            <td className="py-2 px-2">الإجمالي الكلي</td>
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
                      <div ref={reportCaptureRef} dir="rtl" className="report-capture-card">
                        <UnifiedPrintHeader
                          brand={brand}
                          title="تقرير الإخلاءات والإيرادات وصندوق الدفع"
                          subtitle={`من ${repFrom} إلى ${repTo}`}
                          compact
                        />
                        {reportData.paymentSummary && (
                          <div className="grid grid-cols-6 gap-2 mb-4 text-center text-[11px]">
                            {PAYMENT_KEYS.map((k) => (
                              <div
                                key={k}
                                className="border border-slate-300 rounded-lg p-1.5 bg-slate-50"
                              >
                                <div className="font-bold text-slate-600">{k}</div>
                                <div className="font-extrabold tabular-nums">
                                  {(reportData.paymentSummary?.[k] || 0).toLocaleString()} د.ع
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        <table className="w-full border-collapse text-xs text-center">
                          <thead>
                            <tr className="bg-slate-900 text-white">
                              <th className="p-2 border border-slate-900">الغرفة</th>
                              <th className="p-2 border border-slate-900">الإشغالات</th>
                              <th className="p-2 border border-slate-900">المبلغ</th>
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
                                  {row.totalAmount.toLocaleString()} دينار
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-slate-200 font-extrabold">
                              <td className="p-2 border border-slate-400">الإجمالي</td>
                              <td className="p-2 border border-slate-400 tabular-nums">
                                {reportData.grandTotalCount}
                              </td>
                              <td className="p-2 border border-slate-400 tabular-nums">
                                {reportData.grandTotalAmount.toLocaleString()} دينار
                              </td>
                            </tr>
                          </tfoot>
                        </table>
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
          <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-3">
            إدارة الغرف
          </h5>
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
              {ROOM_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={roomBeds}
              onChange={(e) => setRoomBeds(e.target.value)}
              placeholder="1 أو 1+1"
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
                  <th className="py-2 px-1.5">الرقم</th>
                  <th className="py-2 px-1.5">النوع</th>
                  <th className="py-2 px-1.5">الأسرة</th>
                  <th className="py-2 px-1.5">الحالة</th>
                  <th className="py-2 px-1.5">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--theme-border-soft)]">
                {appState.rooms.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-[var(--theme-text-muted)]">
                      لم تتم إضافة غرف بعد.
                    </td>
                  </tr>
                ) : (
                  appState.rooms.map((rm) => {
                    const st = String(rm.status || 'متاحة').trim();
                    const isMaint = st === 'تحت الصيانة';
                    const isOcc = st === 'مشغولة';
                    const isClean = st === 'تحت التنظيف';
                    const badgeCls = isMaint
                      ? 'bg-slate-600 text-white'
                      : isClean
                        ? 'bg-sky-600 text-white'
                        : isOcc
                          ? 'bg-rose-600 text-white'
                          : 'bg-emerald-600 text-white';

                    return (
                      <tr key={rm.id}>
                        <td className="py-2 px-1.5 font-extrabold">{rm.number}</td>
                        <td className="py-2 px-1.5">{rm.type}</td>
                        <td className="py-2 px-1.5 tabular-nums">{rm.beds}</td>
                        <td className="py-2 px-1.5">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${badgeCls}`}>
                            {st}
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
                              {isMaint ? 'تفعيل' : 'صيانة'}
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
                              تعديل
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteRoomTarget(rm)}
                              className="btn-grad-danger px-2 py-1 rounded-md text-[10px]"
                            >
                              حذف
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

      {/* Row 2: Media, Logos, C1/C2/C3, Carousel & Room Photos (1:1 Index.html 4-col grid) */}
      <section className="card-custom p-5">
        <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-3">
          إدارة الشعار والصور والعبارات
        </h5>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Col 1: Hotel Logo (C1) + Hotel Barcode (C3) + System Icon (C2) */}
          <div className="hotel-subtle-box p-3 flex flex-col justify-between gap-3">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">شعار الفندق</h6>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold text-white ${
                    hasCustomLogo ? 'bg-emerald-600' : 'bg-slate-500'
                  }`}
                >
                  {hasCustomLogo ? 'مخصص' : 'افتراضي'}
                </span>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2 mb-2 min-h-[92px] flex items-center justify-center">
                <HotelLogo
                  src={getEffectiveLogoSrc(brand)}
                  alt="شعار الفندق"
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
                  اختيار شعار
                </button>
                <button
                  type="button"
                  disabled={busy || !hasCustomLogo}
                  onClick={handleRemoveLogo}
                  className="btn-grad-danger px-3 py-1.5 text-xs disabled:opacity-45"
                >
                  إزالة
                </button>
              </div>
            </div>

            <div className="border-t border-[var(--theme-border-soft)] pt-3">
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">باركود الفندق</h6>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold text-white ${
                    appState.hotelBarcode ? 'bg-emerald-600' : 'bg-slate-500'
                  }`}
                >
                  {appState.hotelBarcode ? 'مضاف' : 'غير مضاف'}
                </span>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2 mb-2 min-h-[92px] flex items-center justify-center">
                {appState.hotelBarcode ? (
                  <img
                    src={appState.hotelBarcode}
                    alt="باركود الفندق"
                    className="max-h-[80px] max-w-full object-contain rounded-lg"
                  />
                ) : (
                  <span className="text-xs text-slate-400">لا يوجد باركود</span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  ref={barcodeFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleBarcodeFileSelected}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => barcodeFileRef.current?.click()}
                  className="btn-grad-primary flex-1 py-1.5 text-xs"
                >
                  اختيار
                </button>
                <button
                  type="button"
                  disabled={busy || !appState.hotelBarcode}
                  onClick={handleRemoveBarcode}
                  className="btn-grad-danger px-3 py-1.5 text-xs disabled:opacity-45"
                >
                  إزالة
                </button>
              </div>
            </div>
          </div>

          {/* Col 2: Showcase Carousel Images (0 / 10) */}
          <div className="hotel-subtle-box p-3 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">صور الواجهة</h6>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-600 text-white tabular-nums">
                  {appState.carouselImages.length} / 10
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-3 max-h-[240px] overflow-y-auto">
                {appState.carouselImages.length === 0 ? (
                  <div className="col-span-2 py-8 text-center text-xs text-[var(--theme-text-muted)]">
                    لا توجد صور في الواجهة بعد.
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
                        className="absolute top-1 left-1 w-5 h-5 rounded-full bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center cursor-pointer"
                        aria-label="حذف الصورة"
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
                إضافة صور
              </button>
            </div>
          </div>

          {/* Col 3: Showcase Phrases (0 / 10) */}
          <div className="hotel-subtle-box p-3 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">عبارات الواجهة</h6>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-600 text-white tabular-nums">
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
                  placeholder="أضف عبارة..."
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
                    لا توجد عبارات مضافة.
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
                        title="حفظ"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteCarouselText(idx)}
                        className="btn-grad-danger px-2 py-1 text-xs rounded-lg"
                        title="حذف"
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="text-[11px] text-[var(--theme-text-muted)] text-center">
              تظهر تلقائياً في الواجهة
            </div>
          </div>

          {/* Col 4: Room Photos (0 / 5) */}
          <div className="hotel-subtle-box p-3 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">صور الغرف</h6>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-600 text-white tabular-nums">
                  {selectedMediaRoom?.images?.length || 0} / 5
                </span>
              </div>
              <select
                value={selectedMediaRoom?.rowIndex || ''}
                onChange={(e) => setMediaRoomRowIndex(Number(e.target.value))}
                className="hotel-select w-full px-2.5 py-1.5 text-xs font-bold mb-2"
              >
                {appState.rooms.length === 0 ? (
                  <option value="">لا توجد غرف</option>
                ) : (
                  appState.rooms.map((rm) => (
                    <option key={rm.rowIndex} value={rm.rowIndex}>
                      غرفة {rm.number} — {rm.type}
                    </option>
                  ))
                )}
              </select>

              <div className="grid grid-cols-3 gap-1.5 mb-3 max-h-[190px] overflow-y-auto">
                {!selectedMediaRoom || (selectedMediaRoom.images || []).length === 0 ? (
                  <div className="col-span-3 py-8 text-center text-xs text-[var(--theme-text-muted)]">
                    لا توجد صور لهذه الغرفة.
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
                        className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center cursor-pointer"
                        aria-label="حذف الصورة"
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
                إضافة صور
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Row 3: Hotel Map Location (Col 5) & Contact Details (Col 7) */}
      <section className="card-custom p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Map Location */}
          <div className="lg:col-span-5 hotel-subtle-box p-3.5 flex flex-col justify-between gap-2">
            <div>
              <div className="flex justify-between items-center mb-3">
                <h5 className="font-bold text-[var(--theme-accent-primary)] text-sm mb-0 inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4" />
                  <span>موقع الفندق على الخرائط</span>
                </h5>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold text-white ${
                    appState.hotelMapUrl ? 'bg-emerald-600' : 'bg-slate-500'
                  }`}
                >
                  {appState.hotelMapUrl ? 'مثبت' : 'غير مثبت'}
                </span>
              </div>

              <div className="flex items-center gap-2 mb-2">
                <input
                  type="text"
                  dir="ltr"
                  value={hotelMapUrl}
                  onChange={(e) => setHotelMapUrl(e.target.value)}
                  placeholder="رابط الخرائط أو الإحداثيات"
                  className="hotel-input flex-1 px-3 py-2 text-xs font-mono-nums"
                />
                {liveLocationQrPreview && (
                  <div
                    className="border border-slate-300 rounded-lg bg-white p-1 shrink-0"
                    title="باركود الموقع (C4)"
                  >
                    <img
                      src={liveLocationQrPreview}
                      alt="QR الموقع"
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
                <span>موقعي الحالي</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveLocation}
                className="btn-grad-primary flex-1 px-3 py-2 text-xs"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>تثبيت الموقع</span>
              </button>
              {effectiveMapLink && (
                <a
                  href={effectiveMapLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-grad-secondary px-3 py-2 text-xs no-underline"
                >
                  فتح
                </a>
              )}
            </div>
          </div>

          {/* Contact Details */}
          <div className="lg:col-span-7 hotel-subtle-box p-3.5">
            <h5 className="font-bold text-[var(--theme-accent-primary)] text-sm mb-3 inline-flex items-center gap-1.5">
              <Phone className="w-4 h-4" />
              <span>بيانات التواصل</span>
            </h5>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-sm">
              <div className="md:col-span-4">
                <label className="block text-xs font-bold mb-1">اسم الفندق</label>
                <input
                  type="text"
                  value={hotelName}
                  onChange={(e) => setHotelName(e.target.value)}
                  placeholder="اسم الفندق"
                  className="hotel-input w-full px-3 py-1.5 text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-bold mb-1">العنوان</label>
                <input
                  type="text"
                  value={hotelAddress}
                  onChange={(e) => setHotelAddress(e.target.value)}
                  placeholder="المدينة - الشارع"
                  className="hotel-input w-full px-3 py-1.5 text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-bold mb-1">البريد الإلكتروني</label>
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
                <label className="block text-xs font-bold mb-1">هاتف 1</label>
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
                <label className="block text-xs font-bold mb-1">هاتف 2</label>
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
                <label className="block text-xs font-bold mb-1">هاتف 3</label>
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
                <label className="block text-xs font-bold mb-1">الواتساب المعتمد</label>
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
                  حفظ
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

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
              <span>تعديل بيانات الموظف</span>
              <button type="button" onClick={() => setEditEmp(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold mb-1">اسم الموظف</label>
                <input
                  type="text"
                  value={editEmp.name}
                  onChange={(e) => setEditEmp({ ...editEmp, name: e.target.value })}
                  className="hotel-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  الرمز السري (اتركه فارغاً للإبقاء)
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
                  إلغاء
                </button>
                <button type="submit" disabled={busy} className="btn-grad-primary px-5 min-h-[40px] text-xs">
                  حفظ التعديلات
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
            <h4 className="font-extrabold text-base">حذف حساب الموظف</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">
              هل تريد حذف حساب «{deleteEmpTarget.name}» نهائياً؟
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteEmpTarget(null)}
                className="btn-grad-secondary min-h-[40px] text-xs"
              >
                تراجع
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDeleteEmployee}
                className="btn-grad-danger min-h-[40px] text-xs"
              >
                تأكيد الحذف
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
              <span>تعديل بيانات الغرفة</span>
              <button type="button" onClick={() => setEditRoom(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold mb-1">رقم الغرفة</label>
                <input
                  type="text"
                  value={editRoom.number}
                  onChange={(e) => setEditRoom({ ...editRoom, number: e.target.value })}
                  className="hotel-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">نوع الغرفة</label>
                <select
                  value={editRoom.type}
                  onChange={(e) => setEditRoom({ ...editRoom, type: e.target.value as RoomType })}
                  className="hotel-select w-full px-3 py-2"
                >
                  {ROOM_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">الأسرة</label>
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
                  الغرفة تحت الصيانة (منع التسكين){' '}
                  {editRoom.status === 'مشغولة' ? '(غير متاح أثناء الإشغال)' : ''}
                </span>
              </label>

              <div className="flex justify-between gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditRoom(null)}
                  className="btn-grad-secondary px-4 min-h-[40px] text-xs"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-grad-warning px-5 min-h-[40px] text-xs"
                >
                  حفظ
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
              <span>حذف الغرفة</span>
              <button type="button" onClick={() => setDeleteRoomTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <p className="font-bold text-sm mb-1">
                تأكيد حذف الغرفة {deleteRoomTarget.number} نهائياً؟
              </p>
              <p className="text-xs text-[var(--theme-text-muted)]">
                سيتم إزالة الغرفة من جدول الحالة.
              </p>
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmDeleteRoom}
                  className="btn-grad-danger px-5 min-h-[40px] text-xs"
                >
                  حذف
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteRoomTarget(null)}
                  className="btn-grad-secondary px-5 min-h-[40px] text-xs"
                >
                  إلغاء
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
