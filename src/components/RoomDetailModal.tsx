import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bookmark,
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
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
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
import { deactivateRoomGuestPasses } from '../lib/guestServices';
import { type PrintPayload, UnifiedPrintHeader } from './PrintSheet';
import { RoomGuestPassBox } from './RoomGuestPassBox';
import { DocumentLangSelector, ProgramIconImg } from './ShellComponents';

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
  hotelId?: string;
  openServiceRequestsCount?: number;
  onOpenServiceRequests?: (roomNumber: string) => void;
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
  hotelId = '',
  openServiceRequestsCount = 0,
  onOpenServiceRequests,
}) => {
  const { t, tf, trStatus, trPayment, trError, lang } = useI18n();
  const [docLang, setDocLang] = useState<AppLanguage>(lang);
  const [companyName, setCompanyName] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [guestsCount, setGuestsCount] = useState('1');
  const [groupPersonPrice, setGroupPersonPrice] = useState('');
  const [price, setPrice] = useState('');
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
  const [showExtendPayModal, setShowExtendPayModal] = useState(false);
  const [pendingExtendPayAmount, setPendingExtendPayAmount] = useState(0);
  const [authAction, setAuthAction] = useState<
    'checkin' | 'extend_pay' | 'settle_checkout' | 'reservation' | null
  >(null);
  const [authUser, setAuthUser] = useState('__ADMIN__');
  const [authPass, setAuthPass] = useState('');
  const [showAskInvoiceModal, setShowAskInvoiceModal] = useState(false);
  const [showResSendLangModal, setShowResSendLangModal] = useState(false);
  const [pendingResTicket, setPendingResTicket] = useState('');
  const [showPrintChoiceModal, setShowPrintChoiceModal] = useState(false);
  const [checkoutSerial, setCheckoutSerial] = useState('');
  const [pendingCheckoutTicket, setPendingCheckoutTicket] = useState('');
  const [checkoutLatePenalty, setCheckoutLatePenalty] = useState('');
  const [checkoutFines, setCheckoutFines] = useState('');
  const [showCancelResModal, setShowCancelResModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptSerial, setReceiptSerial] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDocLang(lang);
  }, [lang]);

  useEffect(() => {
    if (!room) return;
    setDocLang(lang);
    const comp = room.companyName || '';
    setCompanyName(comp);
    setFromDate(room.fromDate || '');
    setToDate(room.toDate || '');
    setGuestName(room.guestName || '');
    setPhone(room.phone || '');
    setGuestsCount(room.guestsCount || '1');
    setGroupPersonPrice(comp ? room.groupPersonPrice || '' : '');
    setPrice(room.price || '');

    const savedAmt = parseNumericValue(room.discountAmount);
    const savedPct = parseNumericValue(room.discountPercent);
    if (!comp && savedAmt > 0) {
      setDiscountInput(String(savedAmt));
    } else if (!comp && savedPct > 0) {
      const calcN = calcNightsBetweenDates(room.fromDate || '', room.toDate || '');
      const gross = Math.max(0, calcN * parseNumericValue(room.price));
      setDiscountInput(gross > 0 ? String(Math.round((gross * savedPct) / 100)) : '');
    } else {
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
    setShowPrintChoiceModal(false);
    setShowResSendLangModal(false);
    setShowExtendPayModal(false);
    setPendingExtendPayAmount(0);
    setCheckoutLatePenalty('');
    setCheckoutFines('');

    if (currentUser) {
      setAuthUser(currentUser.role === 'ADMIN' ? '__ADMIN__' : currentUser.name);
    }
  }, [room, currentUser, lang]);

  const allRoomNumbersList = useMemo(
    () => allRooms.map((r) => r.number),
    [allRooms]
  );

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
    discountType: 'amount',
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
      setStayAutoHint(t.rmAutoHintStay);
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
      setStayAutoHint(t.rmAutoHintPhone);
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
      setResAutoHint(t.rmAutoHintRes);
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
      setResAutoHint(t.rmAutoHintResPhone);
    }
  };

  const handleDiscountInputChange = (val: string) => {
    setDiscountInput(val);
    if (isCompanyLocked) return;
    const num = parseNumericValue(val);
    if (pricing.grossTotal > 0 && num > pricing.grossTotal) {
      showAlert(t.rmAlertWarnDiscTitle, t.rmDiscExceedGross, 'warn', () =>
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
        t.rmAlertExceedPaidTitle,
        tf('rmAlertExceedPaidMsg', {
          paid: p.toLocaleString(),
          total: pricing.finalTotal.toLocaleString(),
        }),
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
        t.rmAlertExceedDepTitle,
        tf('rmAlertExceedDepMsg', {
          dep: d.toLocaleString(),
          total: resTotal.toLocaleString(),
        }),
        'warn',
        () => setResDeposit('')
      );
    }
  };

  const buildBookingPayload = (actorTicket = '', paidAmountOverride?: number) => {
    const effectivePaid = isCompanyLocked
      ? 0
      : paidAmountOverride !== undefined
        ? Math.max(0, Math.min(pricing.finalTotal, Math.round(paidAmountOverride)))
        : pricing.paidAmount;
    const effectiveRemaining = isCompanyLocked
      ? 0
      : Math.max(0, pricing.finalTotal - effectivePaid);
    return {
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
      discountType: 'amount',
      discountPercent: '0',
      discountAmount: isCompanyLocked ? '0' : String(pricing.discountAmount),
      totalAmount: String(pricing.finalTotal),
      paidAmount: isCompanyLocked ? '0' : String(effectivePaid),
      remainingAmount: isCompanyLocked ? '0' : String(effectiveRemaining),
      paymentMethod: isCompanyLocked ? 'كروب / شركة' : paymentMethod,
      notes: notes.trim(),
      isEdit: isOccupied,
      clearReservation: pendingConvertReservation,
      actorTicket,
    };
  };

  const handleConfirmCleaningDone = async () => {
    setBusy(true);
    try {
      onCaptureUndo(room, tf('rmUndoClean', { room: room.number }));
      const next = await api.setRoomCleaningDone(room.rowIndex);
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert(t.rmCleanDoneTitle, t.rmCleanDoneMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSaveGuestEdit = async () => {
    if (isBlocked) {
      return showAlert(t.rmErrRoomBlockedTitle, t.rmErrRoomBlockedMsg, 'warn');
    }
    if (!guestName.trim()) return showAlert(t.notice, t.rmErrEnterGuest, 'warn');
    if (!phone.trim()) return showAlert(t.notice, t.rmErrEnterPhone, 'warn');
    if (!isCompanyLocked && parseNumericValue(paidAmount) > pricing.finalTotal) {
      return showAlert(t.rmAlertExceedPaidTitle, t.rmErrPaidExceedShort, 'warn', () =>
        setPaidAmount('')
      );
    }
    setBusy(true);
    try {
      onCaptureUndo(room, tf('rmUndoGuestEdit', { room: room.number }));
      const next = await api.saveRoomBooking(buildBookingPayload(''));
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert(t.saved, t.rmSavedGuestMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSaveResEdit = async () => {
    if (isMaintenance) {
      return showAlert(t.rmErrMaintTitle, t.rmErrMaintResEditMsg, 'warn');
    }
    if (!resCustomerName.trim()) return showAlert(t.notice, t.rmErrEnterCustomer, 'warn');
    if (!resPhone.trim()) return showAlert(t.notice, t.rmErrEnterPhone, 'warn');
    if (resDepositNum > resTotal) {
      return showAlert(t.rmAlertExceedDepTitle, t.rmErrDepExceedShort, 'warn', () =>
        setResDeposit('')
      );
    }
    setBusy(true);
    try {
      onCaptureUndo(room, tf('rmUndoResEdit', { room: room.number }));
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
      showAlert(t.saved, t.rmSavedResMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const convertResToStay = () => {
    if (isBlocked) {
      return showAlert(t.rmErrBlockedConvertTitle, t.rmErrBlockedConvertMsg, 'warn');
    }
    onCaptureUndo(room, tf('rmUndoConvert', { room: room.number }));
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
    showAlert(t.rmMovedTitle, t.rmMovedToStayMsg, 'success');
  };

  const startAuthFlow = (type: 'checkin' | 'settle_checkout' | 'reservation') => {
    if (type === 'checkin') {
      if (isBlocked) {
        return showAlert(
          t.rmErrRoomBlockedTitle,
          isMaintenance ? t.rmErrMaintCheckinMsg : t.rmErrCleanCheckinMsg,
          'warn'
        );
      }
      if (!guestName.trim() || !fromDate || !toDate) {
        return showAlert(t.notice, t.rmErrGuestDates, 'warn');
      }
      if (nights <= 0) {
        return showAlert(t.rmErrDatesTitle, t.rmErrDatesOrder, 'warn');
      }
      if (!isCompanyLocked && parseNumericValue(paidAmount) > pricing.finalTotal) {
        return showAlert(t.rmAlertExceedPaidTitle, t.rmErrPaidExceedShort, 'warn', () =>
          setPaidAmount('')
        );
      }
      if (hasBookingOverlap(fromDate, toDate, resFromDate, resToDate)) {
        setShowDateConflictModal(true);
        return;
      }
      if (isOccupied && !isCompanyLocked) {
        const origNights = calcNightsBetweenDates(room.fromDate || '', room.toDate || '');
        const origComp = room.companyName || '';
        const origSavedAmt = parseNumericValue(room.discountAmount);
        const origSavedPct = parseNumericValue(room.discountPercent);
        const origPricing = computeStayPricing({
          companyName: origComp,
          nights: origNights > 0 ? origNights : Math.max(0, Math.round(parseNumericValue(room.nights))),
          guestsCount: Math.max(1, Math.round(parseNumericValue(room.guestsCount) || 1)),
          personPrice: parseNumericValue(room.groupPersonPrice),
          baseNightlyPrice: parseNumericValue(room.price),
          discountType: origSavedAmt > 0 ? 'amount' : origSavedPct > 0 ? 'percent' : 'amount',
          discountInput: origSavedAmt > 0 ? origSavedAmt : origSavedPct,
          paidInput: parseNumericValue(room.paidAmount),
        });
        const storedTotal = parseNumericValue(room.totalAmount);
        const baselineTotal = origPricing.finalTotal > 0 ? origPricing.finalTotal : storedTotal;
        const extensionDiff = Math.max(0, pricing.finalTotal - baselineTotal);
        const payAdd = Math.min(extensionDiff, pricing.remainingAmount);
        if (payAdd > 0) {
          setPendingExtendPayAmount(payAdd);
          setShowExtendPayModal(true);
          return;
        }
      }
    } else if (type === 'reservation') {
      if (isMaintenance) {
        return showAlert(t.rmErrMaintTitle, t.rmErrMaintBookMsg, 'warn');
      }
      if (!resCustomerName.trim() || !resFromDate || !resToDate) {
        return showAlert(t.notice, t.rmErrResDates, 'warn');
      }
      if (resNights <= 0) {
        return showAlert(t.rmErrDatesTitle, t.rmErrResDatesOrder, 'warn');
      }
      if (resDepositNum > resTotal) {
        return showAlert(t.rmAlertExceedDepTitle, t.rmErrDepExceedShort, 'warn', () =>
          setResDeposit('')
        );
      }
      if (hasBookingOverlap(fromDate, toDate, resFromDate, resToDate)) {
        showAlert(t.rmErrOverlapTitle, t.rmErrOverlapMsg, 'warn');
      }
    }

    setPendingExtendPayAmount(0);
    setAuthPass('');
    setAuthAction(type);
  };

  const handleConfirmActor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authPass.trim() || !authAction) return showAlert(t.notice, t.loginEnterPassWarn, 'warn');
    setBusy(true);
    try {
      const res = await api.verifyActor(authUser, authPass);
      setAuthPass('');
      const ticket = res.ticket;
      const action = authAction;
      const extendPayAdd = action === 'extend_pay' ? pendingExtendPayAmount : 0;
      setAuthAction(null);
      setPendingExtendPayAmount(0);

      if (action === 'checkin' || action === 'extend_pay') {
        onCaptureUndo(room, tf('rmUndoCheckin', { room: room.number }));
        const nextPaid =
          action === 'extend_pay' && extendPayAdd > 0
            ? pricing.paidAmount + extendPayAdd
            : undefined;
        const next = await api.saveRoomBooking(buildBookingPayload(ticket, nextPaid));
        SoundFX.playOperation();
        onStateUpdated(next);
        onClose();
      } else if (action === 'settle_checkout') {
        setDocLang(lang);
        setCheckoutLatePenalty('');
        setCheckoutFines('');
        setCheckoutSerial(getNextInvoiceSerialNumber());
        setPendingCheckoutTicket(ticket);
        setShowPrintChoiceModal(true);
      } else if (action === 'reservation') {
        setDocLang(lang);
        setPendingResTicket(ticket);
        setShowAskInvoiceModal(true);
      }
    } catch (err) {
      showAlert(
        t.rmAuthErrTitle,
        err instanceof Error ? trError(err.message) : t.rmAuthErrMsg,
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const docI18n = getI18nForLang(docLang);

  const reservationNoticeRows: Array<{ label: string; value: string }> = [
    { label: docI18n.t.adminColRoomNumber, value: room.number },
    { label: docI18n.t.rmCustomerNameLabel, value: resCustomerName.trim() || '-' },
    { label: docI18n.t.rmMobileLabel, value: resPhone.trim() || '-' },
    { label: docI18n.t.rmFromDateLabel, value: resFromDate || '-' },
    { label: docI18n.t.rmToDateLabel, value: resToDate || '-' },
    { label: docI18n.t.rmNightsLabel, value: String(resNights) },
    { label: docI18n.t.rmNightPriceLabel, value: `${resPriceNum.toLocaleString()} ${docI18n.t.currencyDinar}` },
    { label: docI18n.t.adminTotalShort, value: `${resTotal.toLocaleString()} ${docI18n.t.currencyDinar}` },
    { label: docI18n.t.rmDepositLabel, value: `${resDepositNum.toLocaleString()} ${docI18n.t.currencyDinar}` },
    { label: docI18n.t.rmRemainingLabel, value: `${resRemaining.toLocaleString()} ${docI18n.t.currencyDinar}` },
    { label: docI18n.t.rmPaymentMethodLabel, value: docI18n.trPayment(resPaymentMethod) },
  ];

  const handleSendReservationNotice = async () => {
    const now = new Date();
    await captureStructuredReceiptToPngAndShare({
      brand,
      lang: docLang,
      title: docI18n.t.rmResNoticeTitle,
      rows: reservationNoticeRows,
      footerText: `${now.toLocaleDateString(docI18n.dateLocale)} - ${now.toLocaleTimeString(
        docI18n.dateLocale,
        { hour: '2-digit', minute: '2-digit' }
      )}`,
      showHeaderQrs: true,
      fileName: `invoice-room-${room.number}.png`,
      whatsappPhone: resPhone,
    });
  };

  const handleFinalizeReservation = async (sendInvoice: boolean) => {
    setShowAskInvoiceModal(false);
    if (sendInvoice) {
      await handleSendReservationNotice();
    }
    setBusy(true);
    try {
      onCaptureUndo(room, tf('rmUndoResSave', { room: room.number }));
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
      showAlert(t.rmResConfirmedTitle, t.rmResConfirmedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const latePenaltyNum = Math.max(0, Math.round(parseNumericValue(checkoutLatePenalty)));
  const finesNum = Math.max(0, Math.round(parseNumericValue(checkoutFines)));
  const checkoutTotalDue = pricing.finalTotal + latePenaltyNum + finesNum;

  const checkoutInvoiceRows: Array<{ label: string; value: string }> = [
    { label: docI18n.t.adminColRoomNumber, value: room.number },
    { label: docI18n.t.rmGuestNameLabel, value: guestName.trim() || '-' },
    { label: docI18n.t.rmCompanyGroupLabel, value: companyName.trim() || '-' },
    { label: docI18n.t.rmMobileLabel, value: phone.trim() || '-' },
    { label: docI18n.t.rmArrivalLabel, value: fromDate || '-' },
    { label: docI18n.t.rmDepartureLabel, value: toDate || '-' },
    { label: docI18n.t.rmNightsLabel, value: String(nights) },
    {
      label: isCompanyLocked ? docI18n.t.rmGroupNightRateLabel : docI18n.t.rmNightPriceLabel,
      value:
        isCompanyLocked && pricing.nightlyRate <= 0
          ? docI18n.t.rmCompanyAccountLabel
          : `${pricing.nightlyRate.toLocaleString()} ${docI18n.t.currencyDinar}`,
    },
    ...(!isCompanyLocked && pricing.discountAmount > 0
      ? [
          {
            label: docI18n.t.rmDiscountLabel,
            value: `- ${pricing.discountAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
          },
        ]
      : []),
    ...(latePenaltyNum > 0
      ? [
          {
            label: docI18n.t.rmLatePenaltyLabel,
            value: `+ ${latePenaltyNum.toLocaleString()} ${docI18n.t.currencyDinar}`,
          },
        ]
      : []),
    ...(finesNum > 0
      ? [
          {
            label: docI18n.t.rmFinesLabel,
            value: `+ ${finesNum.toLocaleString()} ${docI18n.t.currencyDinar}`,
          },
        ]
      : []),
    {
      label: docI18n.t.rmNetTotalLabel,
      value:
        isCompanyLocked && checkoutTotalDue <= 0
          ? docI18n.t.rmCompanyAccountLabel
          : `${checkoutTotalDue.toLocaleString()} ${docI18n.t.currencyDinar}`,
    },
    {
      label: docI18n.t.rmRemainingLabel,
      value: isCompanyLocked ? docI18n.t.rmCompanyAccountLabel : `0 ${docI18n.t.currencyDinar}`,
    },
    {
      label: docI18n.t.rmPaymentMethodLabel,
      value: docI18n.trPayment(isCompanyLocked ? 'كروب / شركة' : paymentMethod),
    },
    { label: docI18n.t.rmRecipientLabel, value: currentUser?.name || '-' },
  ];

  const handleFinalizeCheckout = async (mode: 'none' | 'print' | 'whatsapp') => {
    const now = new Date();
    const printedAt = `${now.toLocaleDateString(docI18n.dateLocale)} - ${now.toLocaleTimeString(
      docI18n.dateLocale,
      { hour: '2-digit', minute: '2-digit' }
    )}`;
    const activeSerial = checkoutSerial || getNextInvoiceSerialNumber();

    setShowPrintChoiceModal(false);

    if (mode === 'whatsapp') {
      await captureStructuredReceiptToPngAndShare({
        brand,
        lang: docLang,
        title: docI18n.t.rmCheckoutNoticeTitle,
        serial: activeSerial,
        rows: checkoutInvoiceRows,
        footerText: printedAt,
        showHeaderQrs: true,
        fileName: `invoice-checkout-room-${room.number}.png`,
        whatsappPhone: phone,
      });
    } else if (mode === 'print') {
      onPrint({
        kind: 'invoice',
        lang: docLang,
        brand,
        title: docI18n.t.rmCheckoutNoticeTitle,
        serial: activeSerial,
        printedAt,
        rows: checkoutInvoiceRows,
      });
    }

    setBusy(true);
    try {
      onCaptureUndo(room, tf('rmUndoCheckout', { room: room.number }));
      const next = await api.settleAndCheckoutRoom({
        rowIndex: room.rowIndex,
        totalAmount: pricing.finalTotal,
        latePenalty: latePenaltyNum,
        fines: finesNum,
        paymentMethod: isCompanyLocked ? 'كروب / شركة' : paymentMethod,
        actorTicket: pendingCheckoutTicket,
      });
      setPendingCheckoutTicket('');
      if (hotelId && room.id) {
        void deactivateRoomGuestPasses(hotelId, room.id);
      }
      SoundFX.playOperation();
      onStateUpdated(next);
      onClose();
      showAlert(t.rmCheckedOutTitle, t.rmCheckedOutMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelReservation = async () => {
    setShowCancelResModal(false);
    setBusy(true);
    try {
      onCaptureUndo(room, tf('rmUndoCancelRes', { room: room.number }));
      const next = await api.cancelAdvanceReservation(room.rowIndex);
      SoundFX.playOperation();
      onStateUpdated(next);
      onClose();
      showAlert(t.rmCancelledTitle, t.rmCancelledMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const openPaymentReceipt = () => {
    setDocLang(lang);
    setReceiptSerial(getNextInvoiceSerialNumber());
    setShowReceiptModal(true);
  };

  const receiptRows: Array<{ label: string; value: string }> = [
    { label: docI18n.t.adminColRoomNumber, value: room.number },
    { label: docI18n.t.rmGuestNameLabel, value: guestName.trim() || '-' },
    { label: docI18n.t.rmMobileLabel, value: phone.trim() || '-' },
    { label: docI18n.t.rmFromDateLabel, value: fromDate || '-' },
    { label: docI18n.t.rmToDateLabel, value: toDate || '-' },
    { label: docI18n.t.rmNightsLabel, value: String(nights) },
    { label: docI18n.t.rmTotalDueShort, value: `${pricing.finalTotal.toLocaleString()} ${docI18n.t.currencyDinar}` },
    { label: docI18n.t.rmPaidAmountLabel, value: `${pricing.paidAmount.toLocaleString()} ${docI18n.t.currencyDinar}` },
    { label: docI18n.t.rmRemainingAmountLabel, value: `${pricing.remainingAmount.toLocaleString()} ${docI18n.t.currencyDinar}` },
    { label: docI18n.t.rmPaymentMethodLabel, value: docI18n.trPayment(paymentMethod) },
    { label: docI18n.t.rmRecipientLabel, value: currentUser?.name || '-' },
  ];

  const headerStatusText = trStatus(
    isMaintenance
      ? 'تحت الصيانة'
      : isCleaning
        ? 'تحت التنظيف'
        : isOccupied
          ? 'مشغولة'
          : resHasBookingUI
            ? 'محجوزة'
            : 'متاحة'
  );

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
              {tf('rmDetailsHeader', { room: room.number, status: headerStatusText })}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white/15 border border-white/25 flex items-center justify-center cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
            {/* Status Banners */}
            {isMaintenance && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/35 dark:border-rose-700 p-4 flex items-center gap-2.5 text-sm font-bold text-rose-800 dark:text-rose-200">
                <Wrench className="w-5 h-5 shrink-0" />
                <span>{t.rmMaintLongBanner}</span>
              </div>
            )}

            {isCleaning && (
              <div className="rounded-xl border border-sky-300 bg-sky-50 dark:bg-sky-950/35 dark:border-sky-700 p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="font-bold flex items-center gap-2 text-sky-800 dark:text-sky-200">
                  <Sparkles className="w-5 h-5 shrink-0" />
                  <span>{t.rmCleanLongBanner}</span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmCleaningDone}
                  className="btn-grad-success px-4 py-2 text-xs min-h-[40px]"
                >
                  <Check className="w-4 h-4" />
                  <span>{t.rmConfirmCleanBtn}</span>
                </button>
              </div>
            )}

            {/* Occupied Room Guest Service & Live Notifications Box */}
            {isOccupied && hotelId && (
              <RoomGuestPassBox
                hotelId={hotelId}
                roomId={room.id}
                roomNumber={room.number}
                allRoomNumbers={allRoomNumbersList}
                actorName={currentUser?.role === 'ADMIN' ? t.loginAdminLabel : currentUser?.name || ''}
                openRequestsCount={openServiceRequestsCount}
                onOpenRequests={(rmNum) => {
                  if (onOpenServiceRequests) onOpenServiceRequests(rmNum);
                }}
              />
            )}

            {/* 1. Checkin Box */}
            <section className="checkin-box">
              <div className="section-header-bar">
                <h4 className="font-extrabold text-sm text-[var(--theme-accent-primary)] mb-0">
                  {t.rmSectionStayTitle}
                </h4>
                <button
                  type="button"
                  disabled={busy || isBlocked}
                  onClick={handleQuickSaveGuestEdit}
                  className="px-3.5 py-2 min-h-[38px] rounded-xl border border-[var(--theme-accent-primary)] text-[var(--theme-accent-primary)] text-xs font-bold hover:bg-[var(--app-accent-soft)] cursor-pointer disabled:opacity-45"
                >
                  {t.rmSaveGuestEditBtn}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-sm">
                <div>
                  <label className="block text-xs font-bold mb-1">{t.rmGuestNameLabel}</label>
                  <input
                    type="text"
                    list="guest-name-dl"
                    disabled={isBlocked}
                    value={guestName}
                    onChange={(e) => handleGuestNameChange(e.target.value)}
                    placeholder={t.rmGuestNamePh}
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.rmMobileLabel}</label>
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
                  <label className="block text-xs font-bold mb-1">{t.rmCompanyGroupLabel}</label>
                  <input
                    type="text"
                    list="company-list-dl"
                    disabled={isBlocked}
                    value={companyName}
                    onChange={(e) => handleCompanyChange(e.target.value)}
                    placeholder={t.rmCompanyPh}
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                  {isCompanyLocked && (
                    <div className="text-xs font-bold text-sky-600 dark:text-sky-400 mt-1">
                      {t.rmCompanyHint}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">{t.rmFromLabel}</label>
                  <input
                    type="date"
                    disabled={isBlocked}
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.rmToLabel}</label>
                  <input
                    type="date"
                    disabled={isBlocked}
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">{t.rmNightsLabel}</label>
                  <input
                    type="text"
                    readOnly
                    value={nights}
                    className="hotel-input w-full px-3.5 py-2.5 bg-black/5 dark:bg-white/5 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.rmGuestsCountLabel}</label>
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
                  <div>
                    <label className="block text-xs font-bold mb-1 text-[var(--theme-accent-primary)]">
                      {t.rmGroupPersonPriceLabel}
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
                    {isCompanyLocked ? t.rmRoomNightCalcLabel : t.rmNightPriceLabel}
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
                  <>
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        {t.rmDiscountLabel} ({t.currencyIqd})
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={isBlocked}
                          value={discountInput}
                          onChange={(e) => handleDiscountInputChange(e.target.value)}
                          placeholder="0"
                          className="hotel-input w-full ps-3.5 pe-12 py-2.5 tabular-nums disabled:opacity-50"
                        />
                        <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-[var(--theme-text-muted)]">
                          {t.currencyIqd}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold mb-1 text-emerald-600 dark:text-emerald-400">
                        {t.rmPaidLabel}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={isBlocked}
                        value={paidAmount}
                        onChange={(e) => handlePaidChange(e.target.value)}
                        placeholder="0"
                        className="hotel-input w-full px-3.5 py-2.5 border-emerald-500 tabular-nums disabled:opacity-50"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold mb-1 text-rose-600 dark:text-rose-400">
                        {t.rmRemainingLabel}
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={pricing.remainingAmount}
                        className="hotel-input w-full px-3.5 py-2.5 border-rose-500 font-bold tabular-nums"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold mb-1">{t.rmPaymentMethodLabel}</label>
                      <select
                        disabled={isBlocked}
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        className="hotel-select w-full px-3.5 py-2.5 border-emerald-500 disabled:opacity-50"
                      >
                        {PAY_OPTIONS.map((p) => (
                          <option key={p} value={p}>
                            {trPayment(p)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="md:col-span-2 hotel-subtle-box p-3">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <span className="text-xs font-bold text-[var(--theme-text-muted)]">
                      {t.rmTotalDueLabel}
                    </span>
                    {!isCompanyLocked && pricing.discountAmount > 0 && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-300 text-slate-900 tabular-nums">
                        {tf('rmDiscountBadge', {
                          amt: pricing.discountAmount.toLocaleString(),
                        })}
                      </span>
                    )}
                  </div>
                  <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                    {pricing.finalTotal.toLocaleString()} {t.currencyDinar}
                  </div>
                  {isCompanyLocked && pricing.personPrice > 0 && (
                    <div className="text-xs text-[var(--theme-text-muted)] font-semibold mt-1 tabular-nums">
                      {tf('rmGroupCalcLine', {
                        guests: pricing.guestsCount,
                        rate: pricing.personPrice.toLocaleString(),
                        nights: pricing.nights,
                      })}
                    </div>
                  )}
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold mb-1">{t.rmNotesLabel}</label>
                  <textarea
                    rows={2}
                    disabled={isBlocked}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t.rmNotesPh}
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
                      {t.rmCheckoutSettleBtn}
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
                      <span>{t.rmPaymentReceiptBtn}</span>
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
                    <span>{isOccupied ? t.rmApproveExtendBtn : t.rmApproveCheckinBtn}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* 2. Reservation Box */}
            <section className="reservation-box">
              <div className="section-header-bar">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-extrabold text-sm text-[var(--theme-text-main)] mb-0 inline-flex items-center gap-1.5">
                    <Bookmark className="w-4 h-4 text-amber-600" />
                    <span>{t.rmAdvanceResTitle}</span>
                  </h4>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-amber-400 text-slate-950">
                    {t.rmResBadge}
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
                      <span>{t.rmConvertToStayBtn}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy || isMaintenance}
                    onClick={handleQuickSaveResEdit}
                    className="px-3 py-1.5 min-h-[36px] rounded-xl border border-slate-700 dark:border-slate-300 text-[var(--theme-text-main)] text-xs font-bold cursor-pointer disabled:opacity-45"
                  >
                    {t.rmSaveResEditBtn}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-sm">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold mb-1">{t.rmFromDateLabel}</label>
                  <input
                    type="date"
                    disabled={isMaintenance}
                    value={resFromDate}
                    onChange={(e) => setResFromDate(e.target.value)}
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold mb-1">{t.rmToDateLabel}</label>
                  <input
                    type="date"
                    disabled={isMaintenance}
                    value={resToDate}
                    onChange={(e) => setResToDate(e.target.value)}
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.rmCustomerNameLabel}</label>
                  <input
                    type="text"
                    list="guest-name-dl"
                    disabled={isMaintenance}
                    value={resCustomerName}
                    onChange={(e) => handleResNameChange(e.target.value)}
                    placeholder={t.rmCustomerNameLabel}
                    className="hotel-input w-full px-3.5 py-2.5 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.rmMobileLabel}</label>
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
                  <label className="block text-xs font-bold mb-1">{t.rmNightPriceLabel}</label>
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
                    {t.rmDepositLabel}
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
                  <label className="block text-xs font-bold mb-1">{t.rmPaymentMethodLabel}</label>
                  <select
                    disabled={isMaintenance}
                    value={resPaymentMethod}
                    onChange={(e) => setResPaymentMethod(e.target.value as PaymentMethod)}
                    className="hotel-select w-full px-3.5 py-2.5 border-amber-500 disabled:opacity-50"
                  >
                    {(['FIB', 'Zaincash', 'Fastpay', 'Qcard', 'نقدي'] as PaymentMethod[]).map(
                      (p) => (
                        <option key={p} value={p}>
                          {trPayment(p)}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="mt-3.5 hotel-subtle-box p-2.5 text-center text-xs tabular-nums">
                {tf('rmResSummaryLine', {
                  nights: resNights,
                  total: `${resTotal.toLocaleString()} ${t.currencyDinar}`,
                  deposit: `${resDepositNum.toLocaleString()} ${t.currencyDinar}`,
                  remaining: `${resRemaining.toLocaleString()} ${t.currencyDinar}`,
                })}
              </div>

              <div className="action-bar">
                <div className="action-group">
                  <button
                    type="button"
                    disabled={busy || isMaintenance}
                    onClick={() => startAuthFlow('reservation')}
                    className="btn-grad-warning px-4 py-2.5 text-xs min-h-[42px]"
                  >
                    {t.rmConfirmResBtn}
                  </button>
                  {resHasBookingUI && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setDocLang(lang);
                          setShowResSendLangModal(true);
                        }}
                        className="btn-grad-success px-3.5 py-2.5 text-xs min-h-[42px]"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{t.rmSendInvoiceBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCancelResModal(true)}
                        className="btn-grad-danger px-3.5 py-2.5 text-xs min-h-[42px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t.rmCancelResBtn}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </section>
          </div>

          <div className="px-5 py-3 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] flex justify-end">
            <button type="button" onClick={onClose} className="btn-grad-secondary px-5 py-2 text-xs">
              {t.close}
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
                <span>{t.rmReceiptModalTitle}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 pt-3">
              <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
            </div>

            <div className="p-3 sm:p-4 overflow-y-auto">
              <div dir={docI18n.dir} lang={docLang} className="invoice-capture-card">
                <UnifiedPrintHeader
                  lang={docLang}
                  brand={brand}
                  title={docI18n.t.rmReceiptModalTitle}
                  serial={receiptSerial}
                  compact
                />
                <div className="divide-y divide-dotted divide-slate-300 text-xs">
                  {receiptRows.map((row) => (
                    <div key={row.label} className="flex justify-between items-baseline py-1.5 gap-3">
                      <span className="font-bold text-slate-600 shrink-0">{row.label}</span>
                      <span className="font-extrabold text-slate-900 text-end break-words min-w-0 tabular-nums">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="text-center border-t border-slate-200 mt-3 pt-2 text-[11px] text-slate-500 space-y-1">
                  <ProgramIconImg brand={brand} className="program-footer-icon mx-auto" showSupportPhone />
                  <div>
                    {new Date().toLocaleDateString(docI18n.dateLocale)} -{' '}
                    {new Date().toLocaleTimeString(docI18n.dateLocale, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 p-4 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                {t.close}
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  captureStructuredReceiptToPngAndShare({
                    brand,
                    lang: docLang,
                    title: docI18n.t.rmReceiptModalTitle,
                    serial: receiptSerial,
                    rows: receiptRows,
                    footerText: `${now.toLocaleDateString(docI18n.dateLocale)} - ${now.toLocaleTimeString(
                      docI18n.dateLocale,
                      { hour: '2-digit', minute: '2-digit' }
                    )}`,
                    showHeaderQrs: true,
                    fileName: `receipt-room-${room.number}.png`,
                    whatsappPhone: phone,
                  });
                }}
                className="btn-grad-success min-h-[42px] text-xs"
              >
                <Send className="w-4 h-4" />
                <span>{t.rmSendWhatsappBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setShowReceiptModal(false);
                  onPrint({
                    kind: 'payment_receipt',
                    lang: docLang,
                    brand,
                    title: docI18n.t.rmReceiptModalTitle,
                    serial: receiptSerial,
                    printedAt: `${now.toLocaleDateString(docI18n.dateLocale)} - ${now.toLocaleTimeString(
                      docI18n.dateLocale,
                      { hour: '2-digit', minute: '2-digit' }
                    )}`,
                    rows: receiptRows,
                  });
                }}
                className="btn-grad-primary min-h-[42px] text-xs"
              >
                <Printer className="w-4 h-4" />
                <span>{t.rmPrintReceiptBtn}</span>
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
            <h4 className="font-extrabold text-base">{t.rmConflictHeading}</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">
              {t.rmConflictBody}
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
                {t.rmConflictSkipBtn}
              </button>
              <button
                type="button"
                onClick={() => setShowDateConflictModal(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Extension Payment Confirmation Modal */}
      {showExtendPayModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => {
            setShowExtendPayModal(false);
            setPendingExtendPayAmount(0);
          }}
        >
          <div
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 [background:var(--theme-banner-grad)] text-white">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Receipt className="w-4 h-4 text-emerald-400" />
                <span>{t.rmExtendPayTitle}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowExtendPayModal(false);
                  setPendingExtendPayAmount(0);
                }}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-center">
              <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {pendingExtendPayAmount.toLocaleString()} {t.currencyDinar}
              </div>
              <p className="text-xs leading-relaxed text-[var(--theme-text-muted)] mb-0">
                {tf('rmExtendPayDesc', {
                  amount: pendingExtendPayAmount.toLocaleString(),
                })}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowExtendPayModal(false);
                    setAuthPass('');
                    setAuthAction('extend_pay');
                  }}
                  className="btn-grad-success min-h-[42px] text-xs px-3"
                >
                  {t.rmExtendPayYesBtn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExtendPayModal(false);
                    setPendingExtendPayAmount(0);
                    setAuthPass('');
                    setAuthAction('checkin');
                  }}
                  className="btn-grad-secondary min-h-[42px] text-xs px-3"
                >
                  {t.rmExtendPayLaterBtn}
                </button>
              </div>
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
            <div className="flex items-center justify-between px-5 py-4 [background:var(--theme-banner-grad)] text-white">
              <div className="flex items-center gap-2 font-bold text-sm">
                <ShieldCheck className="w-4 h-4 text-sky-400" />
                <span>{t.rmVerifyHeading}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthAction(null);
                  setPendingExtendPayAmount(0);
                }}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-[var(--theme-text-muted)] mb-0">
                {t.rmVerifyDesc}
              </p>
              <div>
                <label className="block text-xs font-bold mb-1">{t.rmAccountLabel}</label>
                <select
                  value={authUser}
                  onChange={(e) => setAuthUser(e.target.value)}
                  className="hotel-select w-full px-3.5 py-2.5 text-sm"
                >
                  <option value="__ADMIN__">{t.loginAdminLabel}</option>
                  {employees.map((emp) => (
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
                  value={authPass}
                  onChange={(e) => setAuthPass(e.target.value)}
                  placeholder="••••••"
                  className="hotel-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthAction(null);
                    setPendingExtendPayAmount(0);
                  }}
                  className="btn-grad-secondary min-h-[42px] text-xs"
                >
                  {t.cancel}
                </button>
                <button type="submit" disabled={busy} className="btn-grad-primary min-h-[42px] text-xs">
                  {t.rmApproveBtn}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Send Existing Reservation Invoice Language Modal */}
      {showResSendLangModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setShowResSendLangModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Send className="w-9 h-9 text-emerald-600 mx-auto" />
            <h4 className="font-extrabold text-base">{t.docLangSendTitle}</h4>
            <DocumentLangSelector value={docLang} onChange={setDocLang} />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setShowResSendLangModal(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowResSendLangModal(false);
                  await handleSendReservationNotice();
                }}
                className="btn-grad-success min-h-[42px] text-xs"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t.docLangSendBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ask Send Reservation Invoice */}
      {showAskInvoiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl">
            <Send className="w-9 h-9 text-emerald-600 mx-auto" />
            <h4 className="font-extrabold text-base">{t.rmAskResInvoiceTitle}</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">
              {t.rmAskResInvoiceDesc}
            </p>
            <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleFinalizeReservation(true)}
                className="btn-grad-success min-h-[42px] text-xs"
              >
                {t.rmSendAndSaveBtn}
              </button>
              <button
                type="button"
                onClick={() => handleFinalizeReservation(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                {t.rmSaveOnlyBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Checkout Invoice Preview & Export Modal */}
      {showPrintChoiceModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
          onClick={() => {
            setShowPrintChoiceModal(false);
            setPendingCheckoutTicket('');
          }}
        >
          <div
            className="w-full max-w-lg rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="btn-grad-primary rounded-none flex items-center justify-between px-5 py-3.5 text-white">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <Receipt className="w-4 h-4" />
                <span>{t.rmCheckoutChoiceTitle}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPrintChoiceModal(false);
                  setPendingCheckoutTicket('');
                }}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 pt-3 space-y-2.5">
              <DocumentLangSelector value={docLang} onChange={setDocLang} compact />
              <p className="text-[11px] text-[var(--theme-text-muted)] text-center mb-0">
                {t.rmCheckoutChoiceDesc}
              </p>
              <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                <div>
                  <label className="block text-[11px] font-bold mb-1 text-amber-700 dark:text-amber-400">
                    {t.rmLatePenaltyLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={checkoutLatePenalty}
                    onChange={(e) => setCheckoutLatePenalty(e.target.value)}
                    placeholder="0"
                    className="hotel-input w-full px-3 py-1.5 text-xs font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1 text-rose-700 dark:text-rose-400">
                    {t.rmFinesLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={checkoutFines}
                    onChange={(e) => setCheckoutFines(e.target.value)}
                    placeholder="0"
                    className="hotel-input w-full px-3 py-1.5 text-xs font-bold tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="p-3 sm:p-4 overflow-y-auto">
              <div dir={docI18n.dir} lang={docLang} className="invoice-capture-card">
                <UnifiedPrintHeader
                  lang={docLang}
                  brand={brand}
                  title={docI18n.t.rmCheckoutNoticeTitle}
                  serial={checkoutSerial}
                  compact
                />
                <div className="divide-y divide-dotted divide-slate-300 text-xs">
                  {checkoutInvoiceRows.map((row) => (
                    <div key={row.label} className="flex justify-between items-baseline py-1.5 gap-3">
                      <span className="font-bold text-slate-600 shrink-0">{row.label}</span>
                      <span className="font-extrabold text-slate-900 text-end break-words min-w-0 tabular-nums">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="text-center border-t border-slate-200 mt-3 pt-2 text-[11px] text-slate-500 space-y-1">
                  <ProgramIconImg brand={brand} className="program-footer-icon mx-auto" showSupportPhone />
                  <div>
                    {new Date().toLocaleDateString(docI18n.dateLocale)} -{' '}
                    {new Date().toLocaleTimeString(docI18n.dateLocale, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 p-4 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleFinalizeCheckout('none')}
                className="btn-grad-secondary min-h-[42px] text-xs px-2"
              >
                {t.rmFinishNoPrintBtn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleFinalizeCheckout('whatsapp')}
                className="btn-grad-success min-h-[42px] text-xs px-2"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>{t.rmSendWhatsappBtn}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleFinalizeCheckout('print')}
                className="btn-grad-primary min-h-[42px] text-xs px-2"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>{t.rmPrintReceiptBtn}</span>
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
            <h4 className="font-extrabold text-base">{t.rmCancelResHeading}</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">
              {t.rmCancelResBody}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCancelReservation}
                className="btn-grad-danger min-h-[42px] text-xs"
              >
                {t.rmConfirmCancelBtn}
              </button>
              <button
                type="button"
                onClick={() => setShowCancelResModal(false)}
                className="btn-grad-secondary min-h-[42px] text-xs"
              >
                {t.undo}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
