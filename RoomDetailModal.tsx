import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bookmark,
  Briefcase,
  Check,
  Printer,
  Receipt,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  calcNightsBetweenDates,
  captureStructuredReceiptToPngAndShare,
  computeStayPricing,
  getNextInvoiceSerialNumber,
  hasBookingOverlap,
  normalizePaymentMethod,
  parseNumericValue,
  SoundFX,
} from '../lib/utils';
import type {
  AppStateResponse,
  EmployeePublic,
  HotelBrandInfo,
  KnownGuest,
  PaymentMethod,
  RoomData,
  UserRole,
} from '../types';
import { type PrintPayload, UnifiedPrintHeader } from './PrintSheet';

interface Props {
  room: RoomData | null;
  allRooms: RoomData[];
  knownGuests: KnownGuest[];
  employees: EmployeePublic[];
  currentUser: { role: UserRole; name: string } | null;
  brand: HotelBrandInfo;
  onClose: () => void;
  onStateUpdated: (next: AppStateResponse) => void;
  onCaptureUndo: (room: RoomData, label: string) => void;
  onPrint: (payload: PrintPayload) => void;
  showAlert: (
    title: string,
    msg: string,
    tone: 'info' | 'success' | 'warn' | 'error',
    onOk?: () => void
  ) => void;
}

const PAY_OPTIONS: PaymentMethod[] = ['نقدي', 'FIB', 'Zaincash', 'Fastpay', 'Qcard'];

export const RoomDetailModal: React.FC<Props> = ({
  room,
  allRooms,
  knownGuests,
  employees,
  currentUser,
  brand,
  onClose,
  onStateUpdated,
  onCaptureUndo,
  onPrint,
  showAlert,
}) => {
  const [companyName, setCompanyName] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [guestsCount, setGuestsCount] = useState('1');
  const [groupPersonPrice, setGroupPersonPrice] = useState('');
  const [price, setPrice] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'amount'>('percent');
  const [discountInput, setDiscountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('نقدي');
  const [paidAmount, setPaidAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [stayAutoHint, setStayAutoHint] = useState('');

  // Advance Reservation fields
  const [resFromDate, setResFromDate] = useState('');
  const [resToDate, setResToDate] = useState('');
  const [resCustomerName, setResCustomerName] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resPrice, setResPrice] = useState('');
  const [resDeposit, setResDeposit] = useState('');
  const [resPaymentMethod, setResPaymentMethod] = useState<PaymentMethod>('FIB');
  const [resHasBookingUI, setResHasBookingUI] = useState(false);
  const [pendingConvertReservation, setPendingConvertReservation] = useState(false);
  const [resAutoHint, setResAutoHint] = useState('');

  // Sub-modals
  const [showDateConflictModal, setShowDateConflictModal] = useState(false);
  const [authAction, setAuthAction] = useState<'checkin' | 'settle_checkout' | 'reservation' | null>(
    null
  );
  const [authUser, setAuthUser] = useState('__ADMIN__');
  const [authPass, setAuthPass] = useState('');
  const [showAskInvoiceModal, setShowAskInvoiceModal] = useState(false);
  const [pendingResTicket, setPendingResTicket] = useState('');
  const [showPrintChoiceModal, setShowPrintChoiceModal] = useState(false);
  const [pendingCheckoutTicket, setPendingCheckoutTicket] = useState('');
  const [showCancelResModal, setShowCancelResModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptSerial, setReceiptSerial] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!room) return;
    const comp = room.companyName || '';
    setCompanyName(comp);
    setFromDate(room.fromDate || '');
    setToDate(room.toDate || '');
    setGuestName(room.guestName || '');
    setPhone(room.phone || '');
    setGuestsCount(room.guestsCount || '1');
    setGroupPersonPrice(comp ? room.groupPersonPrice || '' : '');
    setPrice(room.price || '');

    const savedPct = parseNumericValue(room.discountPercent);
    const savedAmt = parseNumericValue(room.discountAmount);
    if (!comp && savedPct > 0) {
      setDiscountType('percent');
      setDiscountInput(String(savedPct));
    } else if (!comp && savedAmt > 0) {
      setDiscountType('amount');
      setDiscountInput(String(savedAmt));
    } else {
      setDiscountType('percent');
      setDiscountInput('');
    }

    setPaidAmount(comp ? '' : room.paidAmount || '');
    setNotes(room.notes || '');
    setPaymentMethod(normalizePaymentMethod(room.paymentMethod, 'نقدي'));
    setStayAutoHint('');

    setResFromDate(room.bookingFrom || '');
    setResToDate(room.bookingTo || '');
    setResCustomerName(room.bookingCustomer || '');
    setResPhone(room.bookingPhone || '');
    setResPrice(room.bookingPrice || '');
    setResDeposit(room.bookingDeposit || '');
    setResPaymentMethod(normalizePaymentMethod(room.bookingPayment, 'FIB'));
    setResHasBookingUI(Boolean(room.hasBooking));
    setPendingConvertReservation(false);
    setResAutoHint('');
    setShowReceiptModal(false);

    if (currentUser) {
      setAuthUser(currentUser.role === 'ADMIN' ? '__ADMIN__' : currentUser.name);
    }
  }, [room, currentUser]);

  if (!room) return null;

  const uniqueGuestNames = Array.from(new Set(knownGuests.map((g) => g.name).filter(Boolean)));
  const uniqueGuestPhones = Array.from(new Set(knownGuests.map((g) => g.phone).filter(Boolean)));

  const statusTrim = String(room.status || 'متاحة').trim();
  const isOccupied = statusTrim === 'مشغولة';
  const isMaintenance = statusTrim === 'تحت الصيانة';
  const isCleaning = statusTrim === 'تحت التنظيف';
  const isBlocked = isMaintenance || isCleaning;

  const isCompanyLocked = companyName.trim().length > 0;
  const nights = calcNightsBetweenDates(fromDate, toDate);
  const guestsNum = Math.max(1, Math.round(parseNumericValue(guestsCount) || 1));

  const pricing = computeStayPricing({
    companyName,
    nights,
    guestsCount: guestsNum,
    personPrice: parseNumericValue(groupPersonPrice),
    baseNightlyPrice: parseNumericValue(price),
    discountType,
    discountInput: parseNumericValue(discountInput),
    paidInput: parseNumericValue(paidAmount),
  });

  const resNights = calcNightsBetweenDates(resFromDate, resToDate);
  const resPriceNum = parseNumericValue(resPrice);
  const resTotal = resNights * resPriceNum;
  const resDepositNum = parseNumericValue(resDeposit);
  const resRemaining = Math.max(0, resTotal - resDepositNum);

  const companies = Array.from(
    new Set(allRooms.map((r) => String(r.companyName || '').trim()).filter(Boolean))
  );

  const handleCompanyChange = (val: string) => {
    setCompanyName(val);
    const trimmed = val.trim().toLowerCase();
    if (!trimmed) {
      setGroupPersonPrice('');
      return;
    }
    const match = allRooms.find(
      (r) =>
        r.rowIndex !== room.rowIndex &&
        String(r.companyName || '').trim().toLowerCase() === trimmed
    );
    if (match) {
      if (match.fromDate) setFromDate(match.fromDate);
      if (match.toDate) setToDate(match.toDate);
      if (match.groupPersonPrice && parseNumericValue(match.groupPersonPrice) > 0) {
        setGroupPersonPrice(String(match.groupPersonPrice));
      }
    }
    setDiscountInput('');
    setPaidAmount('');
  };

  const handleGuestNameChange = (val: string) => {
    setGuestName(val);
    const clean = val.trim().toLowerCase();
    if (!clean) {
      setStayAutoHint('');
      return;
    }
    const found = knownGuests.find((g) => g.name.trim().toLowerCase() === clean);
    if (found) {
      if (found.phone) setPhone(found.phone);
      if (found.company && !companyName.trim()) {
        handleCompanyChange(found.company);
      }
      setStayAutoHint('نزيل مسجل مسبقاً: تم إكمال البيانات تلقائياً.');
    } else {
      setStayAutoHint('');
    }
  };

  const handleGuestPhoneChange = (val: string) => {
    setPhone(val);
    const clean = val.replace(/\s+/g, '');
    if (clean.length < 7) return;
    const found = knownGuests.find((g) => g.phone.replace(/\s+/g, '') === clean);
    if (found) {
      if (found.name && !guestName.trim()) setGuestName(found.name);
      if (found.company && !companyName.trim()) handleCompanyChange(found.company);
      setStayAutoHint('رقم مسجل مسبقاً: تم إكمال اسم النزيل تلقائياً.');
    }
  };

  const handleResNameChange = (val: string) => {
    setResCustomerName(val);
    const clean = val.trim().toLowerCase();
    if (!clean) {
      setResAutoHint('');
      return;
    }
    const found = knownGuests.find((g) => g.name.trim().toLowerCase() === clean);
    if (found && found.phone) {
      setResPhone(found.phone);
      setResAutoHint('زبون مسجل مسبقاً: تم إكمال الجوال تلقائياً.');
    } else {
      setResAutoHint('');
    }
  };

  const handleResPhoneChange = (val: string) => {
    setResPhone(val);
    const clean = val.replace(/\s+/g, '');
    if (clean.length < 7) return;
    const found = knownGuests.find((g) => g.phone.replace(/\s+/g, '') === clean);
    if (found && found.name && !resCustomerName.trim()) {
      setResCustomerName(found.name);
      setResAutoHint('رقم مسجل مسبقاً: تم إكمال اسم الزبون تلقائياً.');
    }
  };

  const handleDiscountInputChange = (val: string) => {
    setDiscountInput(val);
    if (isCompanyLocked) return;
    const num = parseNumericValue(val);
    if (discountType === 'percent' && num > 100) {
      showAlert('تنبيه الخصم', 'نسبة الخصم لا يمكن أن تتجاوز 100%.', 'warn', () =>
        setDiscountInput('100')
      );
    } else if (discountType === 'amount' && pricing.grossTotal > 0 && num > pricing.grossTotal) {
      showAlert('تنبيه الخصم', 'مبلغ الخصم أكبر من الإجمالي قبل الخصم.', 'warn', () =>
        setDiscountInput(String(pricing.grossTotal))
      );
    }
  };

  const handlePaidChange = (val: string) => {
    setPaidAmount(val);
    if (isCompanyLocked) return;
    const p = parseNumericValue(val);
    if (p > pricing.finalTotal) {
      showAlert(
        'تجاوز المبلغ',
        `المدفوع (${p.toLocaleString()}) أكبر من الإجمالي المستحق (${pricing.finalTotal.toLocaleString()}). سيتم تصفيره.`,
        'warn',
        () => setPaidAmount('')
      );
    }
  };

  const handleResDepositChange = (val: string) => {
    setResDeposit(val);
    const d = parseNumericValue(val);
    if (d > resTotal) {
      showAlert(
        'تجاوز العربون',
        `العربون (${d.toLocaleString()}) أكبر من الإجمالي (${resTotal.toLocaleString()}). سيتم تصفيره.`,
        'warn',
        () => setResDeposit('')
      );
    }
  };

  const buildBookingPayload = (actorTicket = '') => ({
    rowIndex: room.rowIndex,
    roomNumber: room.number,
    fromDate,
    toDate,
    guestName: guestName.trim(),
    companyName: companyName.trim(),
    phone: phone.trim(),
    nights: String(nights),
    guestsCount: String(pricing.guestsCount),
    groupPersonPrice: isCompanyLocked ? String(pricing.personPrice) : '',
    price: String(pricing.nightlyRate),
    discountPercent: isCompanyLocked ? '0' : String(pricing.discountPercent),
    discountAmount: isCompanyLocked ? '0' : String(pricing.discountAmount),
    totalAmount: String(pricing.finalTotal),
    paidAmount: isCompanyLocked ? '0' : String(pricing.paidAmount),
    remainingAmount: isCompanyLocked ? '0' : String(pricing.remainingAmount),
    paymentMethod: isCompanyLocked ? 'كروب / شركة' : paymentMethod,
    notes: notes.trim(),
    isEdit: isOccupied,
    clearReservation: pendingConvertReservation,
    actorTicket,
  });

  const handleConfirmCleaningDone = async () => {
    setBusy(true);
    try {
      onCaptureUndo(room, `تراجع عن إتمام التنظيف لغرفة ${room.number}`);
      const next = await api.setRoomCleaningDone(room.rowIndex);
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert('تم التأكيد', 'تم إتمام التنظيف وأصبحت الغرفة متاحة الآن.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر تحديث حالة التنظيف.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSaveGuestEdit = async () => {
    if (isBlocked) {
      return showAlert('الغرفة غير متاحة للتسكين', 'يجب إنهاء التنظيف أو الصيانة أولاً.', 'warn');
    }
    if (!guestName.trim()) return showAlert('تنبيه', 'أدخل اسم النزيل.', 'warn');
    if (!phone.trim()) return showAlert('تنبيه', 'أدخل رقم الجوال.', 'warn');
    if (!isCompanyLocked && parseNumericValue(paidAmount) > pricing.finalTotal) {
      return showAlert('تجاوز المبلغ', 'المدفوع أكبر من الإجمالي المستحق.', 'warn', () =>
        setPaidAmount('')
      );
    }
    setBusy(true);
    try {
      onCaptureUndo(room, `تراجع عن تعديل بيانات النزيل لغرفة ${room.number}`);
      const next = await api.saveRoomBooking(buildBookingPayload(''));
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert('تم الحفظ', 'تم تحديث بيانات النزيل بنجاح.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر الحفظ.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSaveResEdit = async () => {
    if (isMaintenance) {
      return showAlert('الغرفة تحت الصيانة', 'أنهِ الصيانة أولاً لتعديل الحجز.', 'warn');
    }
    if (!resCustomerName.trim()) return showAlert('تنبيه', 'أدخل اسم الزبون.', 'warn');
    if (!resPhone.trim()) return showAlert('تنبيه', 'أدخل رقم الجوال.', 'warn');
    if (resDepositNum > resTotal) {
      return showAlert('تجاوز العربون', 'العربون أكبر من الإجمالي.', 'warn', () =>
        setResDeposit('')
      );
    }
    setBusy(true);
    try {
      onCaptureUndo(room, `تراجع عن تعديل بيانات الحجز لغرفة ${room.number}`);
      const next = await api.saveAdvanceReservation({
        rowIndex: room.rowIndex,
        fromDate: resFromDate,
        toDate: resToDate,
        customerName: resCustomerName.trim(),
        phone: resPhone.trim(),
        pricePerNight: String(resPriceNum),
        depositAmount: resDepositNum,
        paymentMethod: resPaymentMethod,
      });
      setResHasBookingUI(true);
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert('تم الحفظ', 'تم تحديث بيانات الحجز بنجاح.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر الحفظ.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const convertResToStay = () => {
    if (isBlocked) {
      return showAlert(
        'تحويل غير متاح حالياً',
        'الغرفة حالياً تحت الصيانة أو التنظيف؛ قم بإتاحتها أولاً ثم حوّل الحجز.',
        'warn'
      );
    }
    onCaptureUndo(room, `تراجع عن تحويل الحجز إلى تسكين لغرفة ${room.number}`);
    if (resFromDate) setFromDate(resFromDate);
    if (resToDate) setToDate(resToDate);
    if (resCustomerName) setGuestName(resCustomerName);
    if (resPhone) setPhone(resPhone);
    if (resPrice) setPrice(resPrice);
    if (resDeposit) setPaidAmount(resDeposit);
    setPaymentMethod(normalizePaymentMethod(resPaymentMethod, 'نقدي'));

    setResFromDate('');
    setResToDate('');
    setResCustomerName('');
    setResPhone('');
    setResPrice('');
    setResDeposit('');
    setResPaymentMethod('FIB');
    setResHasBookingUI(false);
    setPendingConvertReservation(true);
    showAlert(
      'تم النقل',
      'تم نقل بيانات الحجز إلى حقول التسكين؛ اضغط «اعتماد التسكين» للتأكيد النهائي.',
      'success'
    );
  };

  const startAuthFlow = (type: 'checkin' | 'settle_checkout' | 'reservation') => {
    if (type === 'checkin') {
      if (isBlocked) {
        return showAlert(
          'الغرفة غير متاحة للتسكين',
          isMaintenance
            ? 'الغرفة تحت الصيانة من قبل الإدارة.'
            : 'يرجى تأكيد إتمام التنظيف أولاً قبل التسكين.',
          'warn'
        );
      }
      if (!guestName.trim() || !fromDate || !toDate) {
        return showAlert('تنبيه', 'أدخل اسم النزيل وتاريخي الدخول والمغادرة.', 'warn');
      }
      if (nights <= 0) {
        return showAlert('تنبيه التواريخ', 'تاريخ المغادرة يجب أن يكون بعد تاريخ الدخول.', 'warn');
      }
      if (!isCompanyLocked && parseNumericValue(paidAmount) > pricing.finalTotal) {
        return showAlert('تجاوز المبلغ', 'المدفوع أكبر من الإجمالي المستحق.', 'warn', () =>
          setPaidAmount('')
        );
      }
      if (hasBookingOverlap(fromDate, toDate, resFromDate, resToDate)) {
        setShowDateConflictModal(true);
        return;
      }
    } else if (type === 'reservation') {
      if (isMaintenance) {
        return showAlert('الغرفة تحت الصيانة', 'لا يمكن تثبيت حجز لغرفة تحت الصيانة.', 'warn');
      }
      if (!resCustomerName.trim() || !resFromDate || !resToDate) {
        return showAlert('تنبيه', 'أدخل اسم الزبون وفترة الحجز.', 'warn');
      }
      if (resNights <= 0) {
        return showAlert('تنبيه التواريخ', 'تاريخ نهاية الحجز يجب أن يكون بعد تاريخ البداية.', 'warn');
      }
      if (resDepositNum > resTotal) {
        return showAlert('تجاوز العربون', 'العربون أكبر من الإجمالي.', 'warn', () =>
          setResDeposit('')
        );
      }
      if (hasBookingOverlap(fromDate, toDate, resFromDate, resToDate)) {
        showAlert('تداخل مواعيد', 'فترة الحجز تتداخل مع الإقامة الحالية.', 'warn');
      }
    }

    setAuthPass('');
    setAuthAction(type);
  };

  const handleConfirmActor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authPass.trim() || !authAction) return showAlert('تنبيه', 'أدخل الرمز السري.', 'warn');
    setBusy(true);
    try {
      const res = await api.verifyActor(authUser, authPass);
      setAuthPass('');
      const ticket = res.ticket;
      const action = authAction;
      setAuthAction(null);

      if (action === 'checkin') {
        onCaptureUndo(room, `تراجع عن تسجيل/تعديل سكن غرفة ${room.number}`);
        const next = await api.saveRoomBooking(buildBookingPayload(ticket));
        SoundFX.playOperation();
        onStateUpdated(next);
        onClose();
      } else if (action === 'settle_checkout') {
        setPendingCheckoutTicket(ticket);
        setShowPrintChoiceModal(true);
      } else if (action === 'reservation') {
        setPendingResTicket(ticket);
        setShowAskInvoiceModal(true);
      }
    } catch (err) {
      showAlert('خطأ تحقق', err instanceof Error ? err.message : 'تحقق من الحساب والرمز.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const reservationNoticeRows: Array<{ label: string; value: string }> = [
    { label: 'رقم الغرفة', value: room.number },
    { label: 'اسم الزبون', value: resCustomerName.trim() || '-' },
    { label: 'رقم الجوال', value: resPhone.trim() || '-' },
    { label: 'من تاريخ', value: resFromDate || '-' },
    { label: 'إلى تاريخ', value: resToDate || '-' },
    { label: 'عدد الليالي', value: String(resNights) },
    { label: 'سعر الليلة', value: `${resPriceNum.toLocaleString()} دينار` },
    { label: 'الإجمالي', value: `${resTotal.toLocaleString()} دينار` },
    { label: 'العربون', value: `${resDepositNum.toLocaleString()} دينار` },
    { label: 'المتبقي', value: `${resRemaining.toLocaleString()} دينار` },
    { label: 'طريقة الدفع', value: resPaymentMethod },
  ];

  const handleFinalizeReservation = async (sendInvoice: boolean) => {
    setShowAskInvoiceModal(false);
    if (sendInvoice) {
      const now = new Date();
      await captureStructuredReceiptToPngAndShare({
        brand,
        title: 'إشعار حجز غرفة',
        rows: reservationNoticeRows,
        footerText: `${now.toLocaleDateString('ar-IQ')} - ${now.toLocaleTimeString('ar-IQ', {
          hour: '2-digit',
          minute: '2-digit',
        })}`,
        fileName: `invoice-room-${room.number}.png`,
        whatsappPhone: resPhone,
      });
    }
    setBusy(true);
    try {
      onCaptureUndo(room, `تراجع عن تثبيت الحجز لغرفة ${room.number}`);
      const next = await api.saveAdvanceReservation({
        rowIndex: room.rowIndex,
        fromDate: resFromDate,
        toDate: resToDate,
        customerName: resCustomerName.trim(),
        phone: resPhone.trim(),
        pricePerNight: String(resPriceNum),
        depositAmount: resDepositNum,
        paymentMethod: resPaymentMethod,
        actorTicket: pendingResTicket,
      });
      setPendingResTicket('');
      SoundFX.playOperation();
      onStateUpdated(next);
      onClose();
      showAlert('تم التثبيت', 'تم حفظ الحجز بنجاح.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر حفظ الحجز.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFinalizeCheckout = async (shouldPrint: boolean) => {
    setShowPrintChoiceModal(false);
    if (shouldPrint) {
      const now = new Date();
      const rows: Array<{ label: string; value: string }> = [
        { label: 'رقم الغرفة', value: room.number },
        { label: 'اسم النزيل', value: guestName.trim() || '-' },
        { label: 'الشركة / الكروب', value: companyName.trim() || '-' },
        { label: 'رقم الجوال', value: phone.trim() || '-' },
        { label: 'الدخول', value: fromDate || '-' },
        { label: 'المغادرة', value: toDate || '-' },
        { label: 'الليالي', value: String(nights) },
        {
          label: isCompanyLocked ? 'سعر الليلة للكروب' : 'سعر الليلة',
          value:
            isCompanyLocked && pricing.nightlyRate <= 0
              ? 'حساب شركة'
              : `${pricing.nightlyRate.toLocaleString()} دينار`,
        },
      ];
      if (!isCompanyLocked && pricing.discountAmount > 0) {
        rows.push({
          label: `الخصم (${pricing.discountPercent}%)`,
          value: `- ${pricing.discountAmount.toLocaleString()} دينار`,
        });
      }
      rows.push(
        {
          label: 'الإجمالي الصافي',
          value:
            isCompanyLocked && pricing.finalTotal <= 0
              ? 'حساب شركة'
              : `${pricing.finalTotal.toLocaleString()} دينار`,
        },
        { label: 'المتبقي', value: isCompanyLocked ? 'حساب شركة' : '0 دينار' },
        { label: 'طريقة الدفع', value: isCompanyLocked ? 'كروب / شركة' : paymentMethod }
      );

      onPrint({
        kind: 'invoice',
        brand,
        title: 'إشعار تصفية وإخلاء',
        serial: getNextInvoiceSerialNumber(),
        printedAt: `${now.toLocaleDateString('ar-IQ')} - ${now.toLocaleTimeString('ar-IQ', {
          hour: '2-digit',
          minute: '2-digit',
        })}`,
        rows,
      });
    }

    setBusy(true);
    try {
      onCaptureUndo(room, `تراجع عن إخلاء غرفة ${room.number}`);
      const next = await api.settleAndCheckoutRoom({
        rowIndex: room.rowIndex,
        totalAmount: pricing.finalTotal,
        paymentMethod: isCompanyLocked ? 'كروب / شركة' : paymentMethod,
        actorTicket: pendingCheckoutTicket,
      });
      setPendingCheckoutTicket('');
      SoundFX.playOperation();
      onStateUpdated(next);
      onClose();
      showAlert(
        'تم الإخلاء',
        'تمت تصفية الحساب وترحيل السجل إلى الأرشيف وتغيير حالة الغرفة إلى (تحت التنظيف).',
        'success'
      );
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر إتمام الإخلاء.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelReservation = async () => {
    setShowCancelResModal(false);
    setBusy(true);
    try {
      onCaptureUndo(room, `تراجع عن إلغاء حجز غرفة ${room.number}`);
      const next = await api.cancelAdvanceReservation(room.rowIndex);
      SoundFX.playOperation();
      onStateUpdated(next);
      onClose();
      showAlert('تم الإلغاء', 'تم إلغاء الحجز المثبت بنجاح.', 'success');
    } catch (err) {
      showAlert('خطأ', err instanceof Error ? err.message : 'تعذر إلغاء الحجز.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openPaymentReceipt = () => {
    setReceiptSerial(getNextInvoiceSerialNumber());
    setShowReceiptModal(true);
  };

  const receiptRows: Array<{ label: string; value: string }> = [
    { label: 'رقم الغرفة', value: room.number },
    { label: 'اسم النزيل', value: guestName.trim() || '-' },
    { label: 'رقم الجوال', value: phone.trim() || '-' },
    { label: 'من تاريخ', value: fromDate || '-' },
    { label: 'إلى تاريخ', value: toDate || '-' },
    { label: 'عدد الليالي', value: String(nights) },
    { label: 'الإجمالي المستحق', value: `${pricing.finalTotal.toLocaleString()} دينار` },
    { label: 'المبلغ المدفوع', value: `${pricing.paidAmount.toLocaleString()} دينار` },
    { label: 'المبلغ المتبقي', value: `${pricing.remainingAmount.toLocaleString()} دينار` },
    { label: 'طريقة الدفع', value: paymentMethod },
    { label: 'المستلم', value: currentUser?.name || '-' },
  ];

  const headerStatusText = isMaintenance
    ? 'تحت الصيانة'
    : isCleaning
      ? 'تحت التنظيف'
      : isOccupied
        ? 'مشغولة'
        : resHasBookingUI
          ? 'محجوزة'
          : 'متاحة';

  return (
    <>
      <datalist id="guest-name-dl">
        {uniqueGuestNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <datalist id="guest-phone-dl">
        {uniqueGuestPhones.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="company-list-dl">
        {companies.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <div
        className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="w-full sm:max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="btn-grad-primary rounded-none flex items-center justify-between px-5 py-4 text-white">
            <h3 className="font-extrabold text-base">
              تفاصيل الغرفة {room.number} ({headerStatusText})
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white/15 border border-white/25 flex items-center justify-center cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
            {/* Status Banners matching Index.html */}
            {isMaintenance && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/35 dark:border-rose-700 p-4 flex items-center gap-2.5 text-sm font-bold text-rose-800 dark:text-rose-200">
                <Wrench className="w-5 h-5 shrink-0" />
                <span>
                  هذه الغرفة محددة تحت الصيانة من قبل الإدارة — التسكين معطل حالياً ولا يمكن إلغاء
                  الصيانة إلا من لوحة الإدارة.
                </span>
              </div>
            )}

            {isCleaning && (
              <div className="rounded-xl border border-sky-300 bg-sky-50 dark:bg-sky-950/35 dark:border-sky-700 p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="font-bold flex items-center gap-2 text-sky-800 dark:text-sky-200">
                  <Sparkles className="w-5 h-5 shrink-0" />
                  <span>
                    الغرفة تحت التنظيف بعد الإخلاء — يرجى تأكيد إتمام التنظيف لإتاحتها للتسكين.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmCleaningDone}
                  className="btn-grad-success px-4 py-2 text-xs min-h-[40px]"
                >
                  <Check className="w-4 h-4" />
                  <span>تأكيد إتمام التنظيف (إتاحة الغرفة)</span>
                </button>
              </div>
            )}

            {/* 1. Checkin Box (1:1 order with Index.html) */}
            <section className="checkin-box">
              <div className="section-header-bar">
                <h4 className="font-extrabold text-sm text-[var(--theme-accent-primary)] mb-0">
                  التسكين والإقامة
                </h4>
                <button
                  type="button"
                  disabled={busy || isBlocked}
                  onClick={handleQuickSaveGuestEdit}
                  className="px-3.5 py-2 min-h-[38px] rounded-xl border border-[var(--theme-accent-primary)] text-[var(--theme-accent-primary)] text-xs font-bold hover:bg-[var(--app-accent-soft)] cursor-pointer disabled:opacity-45"
                >
                  حفظ تعديل النزيل
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-sm">
                <div>
                  <label className="block text-xs font-bold mb-1">اسم النزيل</label>
                  <input
                    type="text"
                    list="guest-name-dl"
                    disabled={isBlocked}
                    value={guestName}
                    onChange={(e) => handleGuestNameChange(e.target.value)}
                    placeholder="الاسم الكامل"
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">رقم الجوال</label>
                  <input
                    type="tel"
                    list="guest-phone-dl"
                    disabled={isBlocked}
                    value={phone}
                    onChange={(e) => handleGuestPhoneChange(e.target.value)}
                    placeholder="750XXXXXXX"
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>

                {stayAutoHint && (
                  <div className="md:col-span-2 text-xs font-bold text-[var(--theme-accent-primary)]">
                    {stayAutoHint}
                  </div>
                )}

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold mb-1">الشركة / الكروب</label>
                  <input
                    type="text"
                    list="company-list-dl"
                    disabled={isBlocked}
                    value={companyName}
                    onChange={(e) => handleCompanyChange(e.target.value)}
                    placeholder="اسم الشركة أو الكروب..."
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                  {isCompanyLocked && (
                    <div className="text-xs font-bold text-sky-600 dark:text-sky-400 mt-1">
                      حساب كروب: يتم تثبيت سعر الشخص الواحد فقط (بدون دفعة من النزيل أو خصم)،
                      والحساب الكلي مع المتعهد عبر تقرير الكروب.
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">من</label>
                  <input
                    type="date"
                    disabled={isBlocked}
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">إلى</label>
                  <input
                    type="date"
                    disabled={isBlocked}
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">عدد الليالي</label>
                  <input
                    type="text"
                    readOnly
                    value={nights}
                    className="hotel-input w-full px-3.5 py-2.5 bg-black/5 dark:bg-white/5 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">عدد النزلاء</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={isBlocked}
                    value={guestsCount}
                    onChange={(e) => setGuestsCount(e.target.value)}
                    className="hotel-input w-full px-3.5 py-2.5 tabular-nums disabled:opacity-50"
                  />
                </div>

                {isCompanyLocked && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold mb-1 text-[var(--theme-accent-primary)]">
                      سعر الليلة للشخص الواحد (كروب)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={isBlocked}
                      value={groupPersonPrice}
                      onChange={(e) => setGroupPersonPrice(e.target.value)}
                      placeholder="0"
                      className="hotel-input w-full px-3.5 py-2.5 border-blue-500 tabular-nums disabled:opacity-50"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold mb-1">
                    {isCompanyLocked ? 'سعر الغرفة / الليلة (محسوب تلقائياً)' : 'سعر الليلة'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    readOnly={isCompanyLocked}
                    disabled={isBlocked}
                    value={isCompanyLocked ? String(pricing.nightlyRate || 0) : price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="0"
                    className="hotel-input w-full px-3.5 py-2.5 tabular-nums disabled:opacity-50"
                  />
                </div>

                {!isCompanyLocked && (
                  <div>
                    <label className="block text-xs font-bold mb-1">الخصم</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        disabled={isBlocked}
                        value={discountInput}
                        onChange={(e) => handleDiscountInputChange(e.target.value)}
                        placeholder="0"
                        className="hotel-input flex-1 px-3 py-2.5 tabular-nums disabled:opacity-50"
                      />
                      <select
                        disabled={isBlocked}
                        value={discountType}
                        onChange={(e) =>
                          setDiscountType(e.target.value === 'amount' ? 'amount' : 'percent')
                        }
                        className="hotel-select px-2.5 py-2.5 text-xs font-bold max-w-[118px] shrink-0"
                        aria-label="نوع الخصم"
                      >
                        <option value="percent">% نسبة</option>
                        <option value="amount">مبلغ</option>
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold mb-1 text-emerald-600 dark:text-emerald-400">
                    المدفوع
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={isCompanyLocked || isBlocked}
                    value={paidAmount}
                    onChange={(e) => handlePaidChange(e.target.value)}
                    placeholder="0"
                    className="hotel-input w-full px-3.5 py-2.5 border-emerald-500 tabular-nums disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1 text-rose-600 dark:text-rose-400">
                    المتبقي
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={isCompanyLocked ? 0 : pricing.remainingAmount}
                    className="hotel-input w-full px-3.5 py-2.5 border-rose-500 font-bold tabular-nums"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold mb-1">طريقة الدفع</label>
                  <select
                    disabled={isCompanyLocked || isBlocked}
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="hotel-select w-full px-3.5 py-2.5 border-emerald-500 disabled:opacity-50"
                  >
                    {PAY_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 hotel-subtle-box p-3">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <span className="text-xs font-bold text-[var(--theme-text-muted)]">
                      الإجمالي المستحق:
                    </span>
                    {!isCompanyLocked && pricing.discountAmount > 0 && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-300 text-slate-900 tabular-nums">
                        خصم {pricing.discountPercent}% (-{pricing.discountAmount.toLocaleString()} د.ع)
                      </span>
                    )}
                  </div>
                  <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                    {pricing.finalTotal.toLocaleString()} دينار
                  </div>
                  {isCompanyLocked && pricing.personPrice > 0 && (
                    <div className="text-xs text-[var(--theme-text-muted)] font-semibold mt-1 tabular-nums">
                      {pricing.guestsCount} نزلاء × {pricing.personPrice.toLocaleString()} د.ع ×{' '}
                      {pricing.nights} ليالٍ
                    </div>
                  )}
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold mb-1">ملاحظات</label>
                  <textarea
                    rows={2}
                    disabled={isBlocked}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="ملاحظات الإقامة أو التمديد..."
                    className="hotel-input w-full px-3.5 py-2 disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="action-bar">
                <div className="action-group">
                  {isOccupied && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => startAuthFlow('settle_checkout')}
                      className="btn-grad-success px-4 py-2.5 text-xs min-h-[42px]"
                    >
                      إخلاء و تصفية حساب
                    </button>
                  )}
                  {!isBlocked && !isCompanyLocked && (pricing.paidAmount > 0 || isOccupied) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={openPaymentReceipt}
                      className="px-3.5 py-2.5 min-h-[42px] rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Receipt className="w-4 h-4" />
                      <span>سند قبض</span>
                    </button>
                  )}
                </div>
                <div className="action-group">
                  <button
                    type="button"
                    disabled={busy || isBlocked}
                    onClick={() => startAuthFlow('checkin')}
                    className="btn-grad-primary px-5 py-2.5 text-xs min-h-[42px]"
                  >
                    <Check className="w-4 h-4" />
                    <span>{isOccupied ? 'اعتماد التمديد' : 'اعتماد التسكين'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* 2. Reservation Box (1:1 Index.html) */}
            <section className="reservation-box">
              <div className="section-header-bar">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-extrabold text-sm text-[var(--theme-text-main)] mb-0 inline-flex items-center gap-1.5">
                    <Bookmark className="w-4 h-4 text-amber-600" />
                    <span>الحجز المسبق</span>
                  </h4>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-amber-400 text-slate-950">
                    حجز
                  </span>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {resHasBookingUI && (
                    <button
                      type="button"
                      disabled={isBlocked}
                      onClick={convertResToStay}
                      className="btn-grad-success px-3 py-1.5 text-xs min-h-[36px]"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>تحويل إلى تسكين</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy || isMaintenance}
                    onClick={handleQuickSaveResEdit}
                    className="px-3 py-1.5 min-h-[36px] rounded-xl border border-slate-700 dark:border-slate-300 text-[var(--theme-text-main)] text-xs font-bold cursor-pointer disabled:opacity-45"
                  >
                    حفظ تعديل الحجز
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-sm">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold mb-1">من تاريخ</label>
                  <input
                    type="date"
                    disabled={isMaintenance}
                    value={resFromDate}
                    onChange={(e) => setResFromDate(e.target.value)}
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold mb-1">إلى تاريخ</label>
                  <input
                    type="date"
                    disabled={isMaintenance}
                    value={resToDate}
                    onChange={(e) => setResToDate(e.target.value)}
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">اسم الزبون</label>
                  <input
                    type="text"
                    list="guest-name-dl"
                    disabled={isMaintenance}
                    value={resCustomerName}
                    onChange={(e) => handleResNameChange(e.target.value)}
                    placeholder="اسم الزبون"
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">رقم الجوال</label>
                  <input
                    type="tel"
                    list="guest-phone-dl"
                    disabled={isMaintenance}
                    value={resPhone}
                    onChange={(e) => handleResPhoneChange(e.target.value)}
                    placeholder="750XXXXXXX"
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>
              </div>

              {resAutoHint && (
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 mt-2">
                  {resAutoHint}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-sm mt-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">سعر الليلة</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={isMaintenance}
                    value={resPrice}
                    onChange={(e) => setResPrice(e.target.value)}
                    placeholder="0"
                    className="hotel-input w-full px-3.5 py-2.5 tabular-nums disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1 text-emerald-700 dark:text-emerald-400">
                    العربون
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={isMaintenance}
                    value={resDeposit}
                    onChange={(e) => handleResDepositChange(e.target.value)}
                    placeholder="0"
                    className="hotel-input w-full px-3.5 py-2.5 border-emerald-500 tabular-nums disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">طريقة الدفع</label>
                  <select
                    disabled={isMaintenance}
                    value={resPaymentMethod}
                    onChange={(e) => setResPaymentMethod(e.target.value as PaymentMethod)}
                    className="hotel-select w-full px-3.5 py-2.5 border-amber-500 disabled:opacity-50"
                  >
                    {['FIB', 'Zaincash', 'Fastpay', 'Qcard', 'نقدي'].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3.5 hotel-subtle-box p-2.5 text-center text-xs tabular-nums">
                الليالي: <strong>{resNights}</strong> | الإجمالي:{' '}
                <strong className="text-[var(--theme-accent-primary)]">
                  {resTotal.toLocaleString()} دينار
                </strong>{' '}
                | العربون:{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {resDepositNum.toLocaleString()} دينار
                </strong>{' '}
                | المتبقي:{' '}
                <strong className="text-rose-600 dark:text-rose-400">
                  {resRemaining.toLocaleString()} دينار
                </strong>
              </div>

              <div className="action-bar">
                <div className="action-group">
                  <button
                    type="button"
                    disabled={busy || isMaintenance}
                    onClick={() => startAuthFlow('reservation')}
                    className="btn-grad-warning px-4 py-2.5 text-xs min-h-[42px]"
                  >
                    تثبيت الحجز
                  </button>
                  {resHasBookingUI && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const now = new Date();
                          captureStructuredReceiptToPngAndShare({
                            brand,
                            title: 'إشعار حجز غرفة',
                            rows: reservationNoticeRows,
                            footerText: `${now.toLocaleDateString('ar-IQ')} - ${now.toLocaleTimeString(
                              'ar-IQ',
                              { hour: '2-digit', minute: '2-digit' }
                            )}`,
                            fileName: `invoice-room-${room.number}.png`,
                            whatsappPhone: resPhone,
                          });
                        }}
                        className="btn-grad-success px-3.5 py-2.5 text-xs min-h-[42px]"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>إرسال الفاتورة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCancelResModal(true)}
                        className="btn-grad-danger px-3.5 py-2.5 text-xs min-h-[42px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>إلغاء الحجز</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </section>
          </div>

          <div className="px-5 py-3 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] flex justify-end">
            <button type="button" onClick={onClose} className="btn-grad-secondary px-5 py-2 text-xs">
              إغلاق
            </button>
          </div>
        </div>
      </div>

      {/* Payment Receipt Modal */}
      {showReceiptModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setShowReceiptModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="btn-grad-success rounded-none flex items-center justify-between px-5 py-3.5 text-white">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <Receipt className="w-4 h-4" />
                <span>سند قبض دفعة إقامة</span>
              </div>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto">
              <div dir="rtl" className="invoice-capture-card">
                <UnifiedPrintHeader
                  brand={brand}
                  title="سند قبض دفعة إقامة"
                  serial={receiptSerial}
                  compact
                  logoOnly
                />
                <div className="divide-y divide-dotted divide-slate-300 text-xs">
                  {receiptRows.map((row) => (
                    <div key={row.label} className="flex justify-between items-baseline py-1.5 gap-3">
                      <span className="font-bold text-slate-600 shrink-0">{row.label}</span>
                      <span className="font-extrabold text-slate-900 text-left break-words min-w-0 tabular-nums">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="text-center border-t border-slate-200 mt-3 pt-2 text-[11px] text-slate-500">
                  {new Date().toLocaleDateString('ar-IQ')} -{' '}
                  {new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 p-4 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  captureStructuredReceiptToPngAndShare({
                    brand,
                    title: 'سند قبض دفعة إقامة',
                    serial: receiptSerial,
                    rows: receiptRows,
                    footerText: `${now.toLocaleDateString('ar-IQ')} - ${now.toLocaleTimeString(
                      'ar-IQ',
                      { hour: '2-digit', minute: '2-digit' }
                    )}`,
                    fileName: `receipt-room-${room.number}.png`,
                    whatsappPhone: phone,
                  });
                }}
                className="btn-grad-success min-h-[42px] text-xs"
              >
                <Send className="w-4 h-4" />
                <span>إرسال واتساب</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setShowReceiptModal(false);
                  onPrint({
                    kind: 'payment_receipt',
                    brand,
                    title: 'سند قبض دفعة إقامة',
                    serial: receiptSerial,
                    printedAt: `${now.toLocaleDateString('ar-IQ')} - ${now.toLocaleTimeString(
                      'ar-IQ',
                      { hour: '2-digit', minute: '2-digit' }
                    )}`,
                    rows: receiptRows,
                  });
                }}
                className="btn-grad-primary min-h-[42px] text-xs"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة السند</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Date Conflict Skip Modal */}
      {showDateConflictModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl">
            <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
            <h4 className="font-extrabold text-base">تعارض فترة الإقامة</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">
              فترة السكن تتداخل مع حجز مسجل على الغرفة. هل ترغب بتجاوز التنبيه والمتابعة؟
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowDateConflictModal(false);
                  setAuthPass('');
                  setAuthAction('checkin');
                }}
                className="btn-grad-warning min-h-[42px] text-xs"
              >
                تجاوز ومتابعة
              </button>
              <button
                type="button"
                onClick={() => setShowDateConflictModal(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Actor PIN Verification Modal */}
      {authAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <form
            onSubmit={handleConfirmActor}
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 bg-[#0f172a] text-white">
              <div className="flex items-center gap-2 font-bold text-sm">
                <ShieldCheck className="w-4 h-4 text-sky-400" />
                <span>تأكيد الهوية</span>
              </div>
              <button
                type="button"
                onClick={() => setAuthAction(null)}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-[var(--theme-text-muted)] mb-0">
                اختر الحساب وأدخل الرمز السري للاعتماد.
              </p>
              <div>
                <label className="block text-xs font-bold mb-1">الحساب</label>
                <select
                  value={authUser}
                  onChange={(e) => setAuthUser(e.target.value)}
                  className="hotel-select w-full px-3.5 py-2.5 text-sm"
                >
                  <option value="__ADMIN__">Admin</option>
                  {employees.map((emp) => (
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
                  value={authPass}
                  onChange={(e) => setAuthPass(e.target.value)}
                  placeholder="••••••"
                  className="hotel-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setAuthAction(null)}
                  className="btn-grad-secondary min-h-[42px] text-xs"
                >
                  إلغاء
                </button>
                <button type="submit" disabled={busy} className="btn-grad-primary min-h-[42px] text-xs">
                  اعتماد
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Ask Send Reservation Invoice */}
      {showAskInvoiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl">
            <Send className="w-9 h-9 text-emerald-600 mx-auto" />
            <h4 className="font-extrabold text-base">إرسال إشعار الحجز</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">
              إرسال صورة الفاتورة عبر واتساب؟ سيتم توليد صورة الفاتورة وتثبيت الحجز في السجل.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleFinalizeReservation(true)}
                className="btn-grad-success min-h-[42px] text-xs"
              >
                إرسال وتثبيت
              </button>
              <button
                type="button"
                onClick={() => handleFinalizeReservation(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                تثبيت فقط
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Choice on Checkout */}
      {showPrintChoiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl">
            <Printer className="w-9 h-9 text-blue-600 mx-auto" />
            <h4 className="font-extrabold text-base">تصفية الحساب والإخلاء</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">
              طباعة فاتورة التصفية؟ سيتم ترحيل السجل إلى الأرشيف وتحويل الغرفة إلى (تحت التنظيف).
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleFinalizeCheckout(true)}
                className="btn-grad-primary min-h-[42px] text-xs"
              >
                طباعة وإتمام
              </button>
              <button
                type="button"
                onClick={() => handleFinalizeCheckout(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                إتمام بدون طباعة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Reservation Confirm */}
      {showCancelResModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl">
            <Trash2 className="w-9 h-9 text-rose-600 mx-auto" />
            <h4 className="font-extrabold text-base">إلغاء الحجز المثبت</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">
              تأكيد إلغاء الحجز المثبت للغرفة؟ سيتم إزالة بيانات الحجز من الغرفة.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCancelReservation}
                className="btn-grad-danger min-h-[42px] text-xs"
              >
                تأكيد الإلغاء
              </button>
              <button
                type="button"
                onClick={() => setShowCancelResModal(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                تراجع
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
