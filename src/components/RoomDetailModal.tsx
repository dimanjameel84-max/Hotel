import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Sparkles, Wrench, X } from 'lucide-react';
import { api } from '../lib/api';
import { deactivateRoomGuestPasses } from '../lib/guestServices';
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
import {
  getPinAttemptMessage,
  getPinAttemptStatus,
  isInvalidPinError,
  recordPinFailure,
  recordPinSuccess,
  usePinAttemptStatus,
} from '../lib/pinAttemptLimiter';
import {
  calcNightsBetweenDates,
  captureStructuredReceiptToPngAndShare,
  computeStayPricing,
  formatDateWithWeekday,
  getLocalTodayIso,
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
import type { PrintPayload } from './PrintSheet';
import {
  calcDepartureFromNights,
  computeInlineResErrors,
  computeInlineStayErrors,
  getDefaultStayDates,
  hasInvalidMoneyChars,
  normalizeNightsCount,
  type RoomDetailTab,
  serializeSnapshot,
  type StayFormState,
  validateResSubmission,
  validateStaySubmission,
} from './roomDetail/helpers';
import { ReservationTabPanel } from './roomDetail/ReservationTabPanel';
import { RoomDetailSubModals } from './roomDetail/RoomDetailSubModals';
import { StayTabPanel } from './roomDetail/StayTabPanel';
import { RoomDetailTabs } from './roomDetail/TextOptionControls';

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
  onDirectPrint?: (payload: PrintPayload) => void;
  onShare?: (payload: PrintPayload, opts?: { fileName?: string; whatsappPhone?: string }) => void;
  showAlert: (
    title: string,
    msg: string,
    tone: 'info' | 'success' | 'warn' | 'error',
    onOk?: () => void
  ) => void;
  hotelId?: string;
  openServiceRequestsCount?: number;
  onOpenServiceRequests?: (roomNumber: string) => void;
  onOpenTransferGuest?: (srcRowIndex: number) => void;
  onOpenTransferReservation?: (srcRowIndex: number) => void;
}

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
  onDirectPrint,
  onShare,
  showAlert,
  hotelId = '',
  openServiceRequestsCount = 0,
  onOpenServiceRequests,
  onOpenTransferGuest,
  onOpenTransferReservation,
}) => {
  const { t, tf, trStatus, trError, lang } = useI18n();
  const [docLang, setDocLang] = useState<AppLanguage>(lang);
  const [activeTab, setActiveTab] = useState<RoomDetailTab>('stay');

  // Stay fields
  const [companyName, setCompanyName] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [stayNights, setStayNights] = useState<number>(1);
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
  const [resGuestsCount, setResGuestsCount] = useState('1');
  const [resPrice, setResPrice] = useState('');
  const [resDeposit, setResDeposit] = useState('');
  const [resPaymentMethod, setResPaymentMethod] = useState<PaymentMethod>('FIB');
  const [resAutoHint, setResAutoHint] = useState('');

  // Conversion staging & dirty tracking
  const [pendingConvertReservation, setPendingConvertReservation] = useState(false);
  const preConvertStayRef = useRef<StayFormState | null>(null);
  const [baselineKey, setBaselineKey] = useState('');
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);

  // Sub-modals
  const [showDateConflictModal, setShowDateConflictModal] = useState(false);
  const [conflictSource, setConflictSource] = useState<
    'checkin' | 'quick_edit' | 'reservation' | 'res_quick_edit'
  >('checkin');
  const [showExtendPayModal, setShowExtendPayModal] = useState(false);
  const [pendingExtendPayAmount, setPendingExtendPayAmount] = useState(0);
  const [authAction, setAuthAction] = useState<
    'checkin' | 'extend_pay' | 'settle_checkout' | 'reservation' | null
  >(null);
  const [authUser, setAuthUser] = useState('__ADMIN__');
  const [authPass, setAuthPass] = useState('');
  const [showAskInvoiceModal, setShowAskInvoiceModal] = useState(false);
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

  const activeAuthActor = currentUser
    ? currentUser.role === 'ADMIN'
      ? '__ADMIN__'
      : currentUser.name
    : authUser;
  const authAttemptStatus = usePinAttemptStatus('verify', activeAuthActor);

  useEffect(() => {
    if (currentUser) {
      setAuthUser(currentUser.role === 'ADMIN' ? '__ADMIN__' : currentUser.name);
    }
  }, [currentUser]);

  const prevRoomKeyRef = useRef('');
  const isDirtyRef = useRef(false);

  useEffect(() => {
    if (!room) {
      prevRoomKeyRef.current = '';
      return;
    }
    const roomKey = `${room.id || ''}::${room.rowIndex}`;
    const isSameOpenRoom = prevRoomKeyRef.current === roomKey;
    if (isSameOpenRoom && isDirtyRef.current) return;
    prevRoomKeyRef.current = roomKey;
    const defaults = getDefaultStayDates();
    const roomOccupied = String(room.status || 'متاحة').trim() === 'مشغولة';
    const roomHasBooking = Boolean(room.hasBooking);

    const comp = room.companyName || '';
    const initFromDate =
      room.fromDate || roomOccupied ? room.fromDate || '' : defaults.fromDate;
    const rawToDate =
      room.toDate || roomOccupied ? room.toDate || '' : defaults.toDate;
    const calcStayN = calcNightsBetweenDates(initFromDate, rawToDate);
    const initStayNights =
      calcStayN > 0 ? calcStayN : normalizeNightsCount(room.nights, 1);
    const initToDate = initFromDate
      ? calcStayN > 0
        ? rawToDate
        : calcDepartureFromNights(initFromDate, initStayNights)
      : rawToDate;
    const initGuestName = room.guestName || '';
    const initPhone = room.phone || '';
    const initGuestsCount = room.guestsCount || '1';
    const initGroupPersonPrice = comp ? room.groupPersonPrice || '' : '';
    const initPrice = room.price || '';

    let initDiscount = '';
    const savedAmt = parseNumericValue(room.discountAmount);
    const savedPct = parseNumericValue(room.discountPercent);
    if (!comp && savedAmt > 0) {
      initDiscount = String(savedAmt);
    } else if (!comp && savedPct > 0) {
      const calcN = calcNightsBetweenDates(room.fromDate || '', room.toDate || '');
      const gross = Math.max(0, calcN * parseNumericValue(room.price));
      initDiscount = gross > 0 ? String(Math.round((gross * savedPct) / 100)) : '';
    }

    const initPaid = comp ? '' : room.paidAmount || '';
    const initNotes = room.notes || '';
    const initPayMethod = normalizePaymentMethod(room.paymentMethod, 'نقدي');

    const initResFrom =
      roomHasBooking || room.bookingFrom ? room.bookingFrom || '' : defaults.fromDate;
    const rawResTo =
      roomHasBooking || room.bookingTo ? room.bookingTo || '' : defaults.toDate;
    const calcResN = calcNightsBetweenDates(initResFrom, rawResTo);
    const initResNights = calcResN > 0 ? calcResN : 1;
    const initResTo = initResFrom
      ? calcResN > 0
        ? rawResTo
        : calcDepartureFromNights(initResFrom, initResNights)
      : rawResTo;
    const initResCustomer = room.bookingCustomer || '';
    const initResPhone = room.bookingPhone || '';
    const initResPrice = room.bookingPrice || '';
    const initResDeposit = room.bookingDeposit || '';
    const initResPayMethod = normalizePaymentMethod(room.bookingPayment, 'FIB');

    setCompanyName(comp);
    setFromDate(initFromDate);
    setToDate(initToDate);
    setStayNights(initStayNights);
    setGuestName(initGuestName);
    setPhone(initPhone);
    setGuestsCount(initGuestsCount);
    setGroupPersonPrice(initGroupPersonPrice);
    setPrice(initPrice);
    setDiscountInput(initDiscount);
    setPaidAmount(initPaid);
    setNotes(initNotes);
    setPaymentMethod(initPayMethod);
    setStayAutoHint('');

    setResFromDate(initResFrom);
    setResToDate(initResTo);
    setResCustomerName(initResCustomer);
    setResPhone(initResPhone);
    setResGuestsCount('1');
    setResPrice(initResPrice);
    setResDeposit(initResDeposit);
    setResPaymentMethod(initResPayMethod);
    setResAutoHint('');

    setPendingConvertReservation(false);
    preConvertStayRef.current = null;
    setActiveTab(!roomOccupied && roomHasBooking ? 'reservation' : 'stay');

    setShowUnsavedModal(false);
    setShowDateConflictModal(false);
    setShowReceiptModal(false);
    setShowPrintChoiceModal(false);
    setShowAskInvoiceModal(false);
    setShowExtendPayModal(false);
    setShowCancelResModal(false);
    setAuthAction(null);
    setAuthPass('');
    setPendingExtendPayAmount(0);
    setPendingCheckoutTicket('');
    setPendingResTicket('');
    setCheckoutLatePenalty('');
    setCheckoutFines('');

    setBaselineKey(
      serializeSnapshot({
        stay: {
          companyName: comp,
          fromDate: initFromDate,
          toDate: initToDate,
          guestName: initGuestName,
          phone: initPhone,
          guestsCount: initGuestsCount,
          groupPersonPrice: initGroupPersonPrice,
          price: initPrice,
          discountInput: initDiscount,
          paymentMethod: initPayMethod,
          paidAmount: initPaid,
          notes: initNotes,
        },
        res: {
          resFromDate: initResFrom,
          resToDate: initResTo,
          resCustomerName: initResCustomer,
          resPhone: initResPhone,
          resPrice: initResPrice,
          resDeposit: initResDeposit,
          resPaymentMethod: initResPayMethod,
        },
      })
    );
  }, [room]);

  const allRoomNumbersList = useMemo(
    () => allRooms.map((r) => r.number),
    [allRooms]
  );

  const currentSnapshotKey = useMemo(
    () =>
      serializeSnapshot({
        stay: {
          companyName,
          fromDate,
          toDate,
          guestName,
          phone,
          guestsCount,
          groupPersonPrice,
          price,
          discountInput,
          paymentMethod,
          paidAmount,
          notes,
        },
        res: {
          resFromDate,
          resToDate,
          resCustomerName,
          resPhone,
          resPrice,
          resDeposit,
          resPaymentMethod,
        },
      }),
    [
      companyName,
      fromDate,
      toDate,
      guestName,
      phone,
      guestsCount,
      groupPersonPrice,
      price,
      discountInput,
      paymentMethod,
      paidAmount,
      notes,
      resFromDate,
      resToDate,
      resCustomerName,
      resPhone,
      resPrice,
      resDeposit,
      resPaymentMethod,
    ]
  );

  const isDirty = Boolean(baselineKey && currentSnapshotKey !== baselineKey) || pendingConvertReservation;
  isDirtyRef.current = isDirty;

  const hasOpenSubModal =
    showReceiptModal ||
    showDateConflictModal ||
    showExtendPayModal ||
    Boolean(authAction) ||
    showAskInvoiceModal ||
    showPrintChoiceModal ||
    showCancelResModal ||
    showUnsavedModal;

  const requestClose = useCallback(() => {
    if (busy) return;
    if (isDirty) {
      setShowUnsavedModal(true);
    } else {
      onClose();
    }
  }, [busy, isDirty, onClose]);

  useEffect(() => {
    if (!room) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showUnsavedModal) {
        setShowUnsavedModal(false);
        return;
      }
      if (!hasOpenSubModal) {
        requestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [room, hasOpenSubModal, showUnsavedModal, requestClose]);

  const uniqueGuestNames = useMemo(
    () => Array.from(new Set(knownGuests.map((g) => g.name).filter(Boolean))),
    [knownGuests]
  );
  const uniqueGuestPhones = useMemo(
    () => Array.from(new Set(knownGuests.map((g) => g.phone).filter(Boolean))),
    [knownGuests]
  );
  const companies = useMemo(
    () => Array.from(new Set(allRooms.map((r) => String(r.companyName || '').trim()).filter(Boolean))),
    [allRooms]
  );

  if (!room) return null;

  const statusTrim = String(room.status || 'متاحة').trim();
  const isOccupied = statusTrim === 'مشغولة';
  const isMaintenance = statusTrim === 'تحت الصيانة';
  const isCleaning = statusTrim === 'تحت التنظيف';
  const isBlocked = isMaintenance || isCleaning;
  const hasSavedReservation = Boolean(room.hasBooking);

  const isCompanyLocked = companyName.trim().length > 0;
  const nights = calcNightsBetweenDates(fromDate, toDate);
  const guestsNum = Math.max(1, Math.round(parseNumericValue(guestsCount) || 1));

  // Fixed amount discount ONLY (discountType is strictly 'amount')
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

  const stayInlineErrors = computeInlineStayErrors({
    isCompanyLocked,
    discountInput,
    paidAmount,
    grossTotal: pricing.grossTotal,
    finalTotal: pricing.finalTotal,
    formatMsg: (key, vars) => tf(key, vars),
    invalidNumMsg: t.rmErrInvalidNum,
  });

  const resInlineErrors = computeInlineResErrors({
    resDeposit,
    resTotal,
    formatMsg: (key, vars) => tf(key, vars),
    invalidNumMsg: t.rmErrInvalidNum,
  });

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
      const nextFrom = match.fromDate || fromDate;
      const nextTo = match.toDate || toDate;
      if (match.fromDate) setFromDate(match.fromDate);
      if (match.toDate) setToDate(match.toDate);
      const matchN = calcNightsBetweenDates(nextFrom, nextTo);
      if (matchN > 0) setStayNights(matchN);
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

  const handleStayFromDateChange = (nextFrom: string) => {
    setFromDate(nextFrom);
    if (nextFrom) {
      setToDate(calcDepartureFromNights(nextFrom, stayNights));
    } else {
      setToDate('');
    }
  };

  const handleStayNightsChange = (nextNights: number) => {
    const safeN = normalizeNightsCount(nextNights, 1);
    setStayNights(safeN);
    const baseFrom = fromDate || getLocalTodayIso();
    if (!fromDate) setFromDate(baseFrom);
    setToDate(calcDepartureFromNights(baseFrom, safeN));
  };

  const handleResFromDateChange = (nextFrom: string) => {
    setResFromDate(nextFrom);
    if (nextFrom && (!resToDate || resToDate <= nextFrom)) {
      setResToDate(calcDepartureFromNights(nextFrom, 1));
    }
  };

  const handleResToDateChange = (nextTo: string) => {
    if (nextTo && resFromDate && nextTo <= resFromDate) {
      setResToDate(calcDepartureFromNights(resFromDate, 1));
      return;
    }
    setResToDate(nextTo);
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

  const executeQuickSaveGuestEdit = async () => {
    setBusy(true);
    try {
      onCaptureUndo(room, tf('rmUndoGuestEdit', { room: room.number }));
      const next = await api.saveRoomBooking(buildBookingPayload(''));
      SoundFX.playOperation();
      setBaselineKey(currentSnapshotKey);
      onStateUpdated(next);
      showAlert(t.saved, t.rmSavedGuestMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSaveGuestEdit = async () => {
    const failure = validateStaySubmission({
      mode: 'quick_edit',
      isBlocked,
      isMaintenance,
      isOccupied,
      guestName,
      phone,
      fromDate,
      toDate,
      nights,
      inlineErrors: stayInlineErrors,
      t: t as Record<string, string>,
    });
    if (failure) {
      return showAlert(t[failure.titleKey], failure.msg, 'warn');
    }
    if (
      hasSavedReservation &&
      !pendingConvertReservation &&
      hasBookingOverlap(fromDate, toDate, room.bookingFrom || resFromDate, room.bookingTo || resToDate)
    ) {
      setConflictSource('quick_edit');
      setShowDateConflictModal(true);
      return;
    }
    await executeQuickSaveGuestEdit();
  };

  const executeQuickSaveResEdit = async () => {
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
      SoundFX.playOperation();
      setBaselineKey(currentSnapshotKey);
      onStateUpdated(next);
      showAlert(t.saved, t.rmSavedResMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSaveResEdit = async () => {
    const failure = validateResSubmission({
      mode: 'quick_edit',
      isMaintenance,
      hasSavedReservation,
      pendingConvertReservation,
      resCustomerName,
      resPhone,
      resFromDate,
      resToDate,
      resNights,
      inlineErrors: resInlineErrors,
      t: t as Record<string, string>,
    });
    if (failure) {
      return showAlert(t[failure.titleKey], failure.msg, 'warn');
    }
    if (
      isOccupied &&
      hasBookingOverlap(room.fromDate || fromDate, room.toDate || toDate, resFromDate, resToDate)
    ) {
      setConflictSource('res_quick_edit');
      setShowDateConflictModal(true);
      return;
    }
    await executeQuickSaveResEdit();
  };

  const handleConvertResToStay = () => {
    if (isBlocked) {
      return showAlert(t.rmErrBlockedConvertTitle, t.rmErrBlockedConvertMsg, 'warn');
    }
    if (isOccupied) {
      return showAlert(t.rmErrBlockedConvertTitle, t.rmErrOccupiedConvertMsg, 'warn');
    }
    // Preserve previous Stay state so transfer can be cancelled cleanly without data loss
    preConvertStayRef.current = {
      companyName,
      fromDate,
      toDate,
      guestName,
      phone,
      guestsCount,
      groupPersonPrice,
      price,
      discountInput,
      paymentMethod,
      paidAmount,
      notes,
    };

    if (resFromDate) setFromDate(resFromDate);
    if (resToDate) setToDate(resToDate);
    const convN = calcNightsBetweenDates(resFromDate, resToDate);
    if (convN > 0) setStayNights(convN);
    if (resCustomerName) setGuestName(resCustomerName);
    if (resPhone) setPhone(resPhone);
    if (resPrice) setPrice(resPrice);
    if (resDeposit) setPaidAmount(resDeposit);
    setPaymentMethod(normalizePaymentMethod(resPaymentMethod, 'نقدي'));
    setCompanyName('');
    setGroupPersonPrice('');
    setDiscountInput('');

    // Keep reservation values intact in state until saveRoomBooking succeeds with clearReservation: true
    setPendingConvertReservation(true);
    setActiveTab('stay');
    showAlert(t.rmConvertPendingTitle, t.rmMovedToStayMsg, 'info');
  };

  const handleCancelPendingConvert = () => {
    const prev = preConvertStayRef.current;
    if (prev) {
      setCompanyName(prev.companyName);
      setFromDate(prev.fromDate);
      setToDate(prev.toDate);
      const prevN = calcNightsBetweenDates(prev.fromDate, prev.toDate);
      if (prevN > 0) setStayNights(prevN);
      setGuestName(prev.guestName);
      setPhone(prev.phone);
      setGuestsCount(prev.guestsCount);
      setGroupPersonPrice(prev.groupPersonPrice);
      setPrice(prev.price);
      setDiscountInput(prev.discountInput);
      setPaymentMethod(prev.paymentMethod);
      setPaidAmount(prev.paidAmount);
      setNotes(prev.notes);
    }
    preConvertStayRef.current = null;
    setPendingConvertReservation(false);
  };

  const startAuthFlow = (type: 'checkin' | 'settle_checkout' | 'reservation') => {
    if (type === 'checkin') {
      const failure = validateStaySubmission({
        mode: 'checkin',
        isBlocked,
        isMaintenance,
        isOccupied,
        guestName,
        phone,
        fromDate,
        toDate,
        nights,
        inlineErrors: stayInlineErrors,
        t: t as Record<string, string>,
      });
      if (failure) {
        return showAlert(t[failure.titleKey], failure.msg, 'warn');
      }
      if (
        hasSavedReservation &&
        !pendingConvertReservation &&
        hasBookingOverlap(fromDate, toDate, room.bookingFrom || resFromDate, room.bookingTo || resToDate)
      ) {
        setConflictSource('checkin');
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
      const failure = validateResSubmission({
        mode: 'confirm',
        isMaintenance,
        hasSavedReservation,
        pendingConvertReservation,
        resCustomerName,
        resPhone,
        resFromDate,
        resToDate,
        resNights,
        inlineErrors: resInlineErrors,
        t: t as Record<string, string>,
      });
      if (failure) {
        return showAlert(t[failure.titleKey], failure.msg, 'warn');
      }
      if (
        isOccupied &&
        hasBookingOverlap(room.fromDate || fromDate, room.toDate || toDate, resFromDate, resToDate)
      ) {
        setConflictSource('reservation');
        setShowDateConflictModal(true);
        return;
      }
    }

    setPendingExtendPayAmount(0);
    setAuthPass('');
    setAuthAction(type);
  };

  const handleConfirmActor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authAction) return;
    const liveStatus = getPinAttemptStatus('verify', activeAuthActor);
    if (liveStatus.isDisabled) {
      return showAlert(t.rmAuthErrTitle, getPinAttemptMessage(liveStatus, lang), 'error');
    }
    if (!authPass.trim()) return showAlert(t.notice, t.loginEnterPassWarn, 'warn');
    setBusy(true);
    try {
      const res = await api.verifyActor(activeAuthActor, authPass);
      recordPinSuccess('verify', activeAuthActor);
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
        setPendingConvertReservation(false);
        preConvertStayRef.current = null;
        setBaselineKey(currentSnapshotKey);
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
      if (isInvalidPinError(err)) {
        const nextStatus = recordPinFailure('verify', activeAuthActor);
        if (nextStatus.isDisabled) {
          showAlert(t.rmAuthErrTitle, getPinAttemptMessage(nextStatus, lang), 'error');
          return;
        }
      }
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

  const buildReservationInvoicePayload = (targetLang: AppLanguage): PrintPayload => {
    const buildDynamic = (l: AppLanguage) => {
      const i = getI18nForLang(l);
      const now = new Date();
      return {
        title: i.t.rmResNoticeTitle,
        printedAt: `${now.toLocaleDateString(i.dateLocale)} - ${now.toLocaleTimeString(
          i.dateLocale,
          { hour: '2-digit', minute: '2-digit' }
        )}`,
        rows: [
          { label: i.t.adminColRoomNumber, value: room.number },
          { label: i.t.rmCustomerNameLabel, value: resCustomerName.trim() || '-' },
          { label: i.t.rmMobileLabel, value: resPhone.trim() || '-' },
          { label: i.t.rmFromDateLabel, value: formatDateWithWeekday(resFromDate, l) || '-' },
          { label: i.t.rmToDateLabel, value: formatDateWithWeekday(resToDate, l) || '-' },
          { label: i.t.rmGuestsCountLabel, value: resGuestsCount.trim() || '1' },
          { label: i.t.rmNightsLabel, value: String(resNights) },
          {
            label: i.t.rmNightPriceLabel,
            value: `${resPriceNum.toLocaleString()} ${i.t.currencyDinar}`,
          },
          {
            label: i.t.adminTotalShort,
            value: `${resTotal.toLocaleString()} ${i.t.currencyDinar}`,
          },
          {
            label: i.t.rmDepositLabel,
            value: `${resDepositNum.toLocaleString()} ${i.t.currencyDinar}`,
          },
          {
            label: i.t.rmRemainingLabel,
            value: `${resRemaining.toLocaleString()} ${i.t.currencyDinar}`,
          },
          { label: i.t.rmPaymentMethodLabel, value: i.trPayment(resPaymentMethod) },
        ],
      };
    };
    const initial = buildDynamic(targetLang);
    return {
      kind: 'invoice',
      lang: targetLang,
      brand,
      title: initial.title,
      serial: '',
      printedAt: initial.printedAt,
      rows: initial.rows,
      renderByLang: buildDynamic,
      whatsappPhone: resPhone,
      fileName: `invoice-room-${room.number}.png`,
    };
  };

  const handleOpenReservationNoticePreview = () => {
    const payload = buildReservationInvoicePayload(lang);
    if (onShare) {
      onShare(payload, {
        fileName: `invoice-room-${room.number}.png`,
        whatsappPhone: resPhone,
      });
    } else {
      onPrint(payload);
    }
  };

  // SAVE FIRST -> confirm persistence -> ONLY THEN send invoice
  const handleFinalizeReservation = async (sendInvoice: boolean) => {
    const failure = validateResSubmission({
      mode: 'confirm',
      isMaintenance,
      hasSavedReservation,
      pendingConvertReservation,
      resCustomerName,
      resPhone,
      resFromDate,
      resToDate,
      resNights,
      inlineErrors: resInlineErrors,
      t: t as Record<string, string>,
    });
    if (failure) {
      setShowAskInvoiceModal(false);
      return showAlert(t[failure.titleKey], failure.msg, 'warn');
    }

    setShowAskInvoiceModal(false);
    setBusy(true);
    let savedNext: AppStateResponse | null = null;
    try {
      onCaptureUndo(room, tf('rmUndoResSave', { room: room.number }));
      savedNext = await api.saveAdvanceReservation({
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
    } catch (err) {
      const detail = err instanceof Error ? trError(err.message) : '';
      showAlert(
        t.error,
        detail ? `${t.rmErrSaveFailedNoPrint}\n${detail}` : t.rmErrSaveFailedNoPrint,
        'error'
      );
      setBusy(false);
      return;
    }

    setPendingResTicket('');
    SoundFX.playOperation();
    setBaselineKey(currentSnapshotKey);
    onStateUpdated(savedNext);

    const resInvoicePayload = sendInvoice ? buildReservationInvoicePayload(lang) : null;
    setBusy(false);
    onClose();
    if (resInvoicePayload) {
      if (onShare) {
        onShare(resInvoicePayload, {
          fileName: `invoice-room-${room.number}.png`,
          whatsappPhone: resPhone,
        });
      } else {
        onPrint(resInvoicePayload);
      }
      return;
    }
    showAlert(t.rmResConfirmedTitle, t.rmResConfirmedMsg, 'success');
  };

  const latePenaltyNum = hasInvalidMoneyChars(checkoutLatePenalty)
    ? 0
    : Math.max(0, Math.round(parseNumericValue(checkoutLatePenalty)));
  const finesNum = hasInvalidMoneyChars(checkoutFines)
    ? 0
    : Math.max(0, Math.round(parseNumericValue(checkoutFines)));
  const checkoutTotalDue = pricing.finalTotal + latePenaltyNum + finesNum;

  const checkoutInvoiceRows: Array<{ label: string; value: string }> = [
    { label: docI18n.t.adminColRoomNumber, value: room.number },
    { label: docI18n.t.rmGuestNameLabel, value: guestName.trim() || '-' },
    { label: docI18n.t.rmCompanyGroupLabel, value: companyName.trim() || '-' },
    { label: docI18n.t.rmMobileLabel, value: phone.trim() || '-' },
    { label: docI18n.t.rmArrivalLabel, value: formatDateWithWeekday(fromDate, docLang) || '-' },
    { label: docI18n.t.rmDepartureLabel, value: formatDateWithWeekday(toDate, docLang) || '-' },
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

  // SAVE FIRST -> confirm checkout persistence -> ONLY THEN print or send WhatsApp
  const handleFinalizeCheckout = async (mode: 'none' | 'print' | 'whatsapp') => {
    if (hasInvalidMoneyChars(checkoutLatePenalty) || hasInvalidMoneyChars(checkoutFines)) {
      return showAlert(t.notice, t.rmErrInvalidNum, 'warn');
    }
    const now = new Date();
    const printedAt = `${now.toLocaleDateString(docI18n.dateLocale)} - ${now.toLocaleTimeString(
      docI18n.dateLocale,
      { hour: '2-digit', minute: '2-digit' }
    )}`;
    const activeSerial = checkoutSerial || getNextInvoiceSerialNumber();

    setShowPrintChoiceModal(false);
    setBusy(true);

    let savedNext: AppStateResponse | null = null;
    try {
      onCaptureUndo(room, tf('rmUndoCheckout', { room: room.number }));
      savedNext = await api.settleAndCheckoutRoom({
        rowIndex: room.rowIndex,
        totalAmount: pricing.finalTotal,
        latePenalty: latePenaltyNum,
        fines: finesNum,
        paymentMethod: isCompanyLocked ? 'كروب / شركة' : paymentMethod,
        actorTicket: pendingCheckoutTicket,
      });
    } catch (err) {
      const detail = err instanceof Error ? trError(err.message) : '';
      showAlert(
        t.error,
        detail ? `${t.rmErrSaveFailedNoPrint}\n${detail}` : t.rmErrSaveFailedNoPrint,
        'error'
      );
      setBusy(false);
      return;
    }

    setPendingCheckoutTicket('');
    if (hotelId && room.id) {
      void deactivateRoomGuestPasses(hotelId, room.id);
    }
    SoundFX.playOperation();
    setBaselineKey(currentSnapshotKey);
    onStateUpdated(savedNext);

    let shareFailed = false;
    if (mode === 'whatsapp') {
      try {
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
      } catch {
        shareFailed = true;
      }
    } else if (mode === 'print') {
      try {
        const triggerPrint = onDirectPrint || onPrint;
        triggerPrint({
          kind: 'invoice',
          lang: docLang,
          brand,
          title: docI18n.t.rmCheckoutNoticeTitle,
          serial: activeSerial,
          printedAt,
          rows: checkoutInvoiceRows,
        });
      } catch {
        shareFailed = true;
      }
    }

    setBusy(false);
    onClose();
    showAlert(
      t.rmCheckedOutTitle,
      shareFailed ? t.rmSavedShareFailedMsg : t.rmCheckedOutMsg,
      shareFailed ? 'warn' : 'success'
    );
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
    { label: docI18n.t.rmFromDateLabel, value: formatDateWithWeekday(fromDate, docLang) || '-' },
    { label: docI18n.t.rmToDateLabel, value: formatDateWithWeekday(toDate, docLang) || '-' },
    { label: docI18n.t.rmNightsLabel, value: String(nights) },
    {
      label: docI18n.t.rmTotalDueShort,
      value: `${pricing.finalTotal.toLocaleString()} ${docI18n.t.currencyDinar}`,
    },
    {
      label: docI18n.t.rmPaidAmountLabel,
      value: `${pricing.paidAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
    },
    {
      label: docI18n.t.rmRemainingAmountLabel,
      value: `${pricing.remainingAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
    },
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
          : hasSavedReservation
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
        className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
        onClick={requestClose}
      >
        <div
          className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] shadow-xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="btn-grad-primary rounded-none flex items-center justify-between px-4 sm:px-5 py-2.5 text-white shrink-0">
            <h3 className="font-extrabold text-sm sm:text-base mb-0">
              {tf('rmDetailsHeader', { room: room.number, status: headerStatusText })}
            </h3>
            <button
              type="button"
              onClick={requestClose}
              className="min-h-[34px] min-w-[34px] rounded-xl bg-white/15 border border-white/25 flex items-center justify-center cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Status-Tinted Tabs */}
          <RoomDetailTabs
            activeTab={activeTab}
            onChange={setActiveTab}
            stayLabel={t.rmTabStay}
            reservationLabel={t.rmTabReservation}
            roomStatus={
              isMaintenance
                ? 'maintenance'
                : isCleaning
                  ? 'cleaning'
                  : isOccupied
                    ? 'occupied'
                    : 'available'
            }
            hasReservationBadge={hasSavedReservation}
            pendingConvertBadge={pendingConvertReservation}
          />

          {/* Scrollable Body */}
          <div className="p-3.5 sm:p-5 overflow-y-auto space-y-3">
            {/* Status Banners */}
            {isMaintenance && (
              <div className="rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100/90 dark:bg-slate-800/70 px-3 py-2 flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Wrench className="w-4 h-4 shrink-0" />
                <span>{t.rmMaintLongBanner}</span>
              </div>
            )}

            {isCleaning && (
              <div className="rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-bold flex items-center gap-2 text-sky-900 dark:text-sky-200">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>{t.rmCleanLongBanner}</span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmCleaningDone}
                  className="btn-grad-success px-3.5 h-9 text-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{t.rmConfirmCleanBtn}</span>
                </button>
              </div>
            )}

            {/* Active Tab Panel */}
            {activeTab === 'stay' ? (
              <StayTabPanel
                room={room}
                hotelId={hotelId}
                allRoomNumbersList={allRoomNumbersList}
                actorName={currentUser?.role === 'ADMIN' ? t.loginAdminLabel : currentUser?.name || ''}
                openServiceRequestsCount={openServiceRequestsCount}
                onOpenServiceRequests={onOpenServiceRequests}
                isOccupied={isOccupied}
                isBlocked={isBlocked}
                isCompanyLocked={isCompanyLocked}
                busy={busy}
                pendingConvertReservation={pendingConvertReservation}
                onCancelPendingConvert={handleCancelPendingConvert}
                guestName={guestName}
                phone={phone}
                companyName={companyName}
                fromDate={fromDate}
                toDate={toDate}
                guestsCount={guestsCount}
                groupPersonPrice={groupPersonPrice}
                price={price}
                discountInput={discountInput}
                paidAmount={paidAmount}
                paymentMethod={paymentMethod}
                notes={notes}
                stayAutoHint={stayAutoHint}
                nights={nights}
                pricing={pricing}
                inlineErrors={stayInlineErrors}
                onGuestNameChange={handleGuestNameChange}
                onPhoneChange={handleGuestPhoneChange}
                onCompanyChange={handleCompanyChange}
                onFromDateChange={handleStayFromDateChange}
                onNightsChange={handleStayNightsChange}
                onGuestsCountChange={setGuestsCount}
                onGroupPersonPriceChange={setGroupPersonPrice}
                onPriceChange={setPrice}
                onDiscountChange={setDiscountInput}
                onPaidChange={setPaidAmount}
                onPaymentMethodChange={setPaymentMethod}
                onNotesChange={setNotes}
                onQuickSaveGuestEdit={handleQuickSaveGuestEdit}
                onOpenPaymentReceipt={openPaymentReceipt}
                onStartCheckout={() => startAuthFlow('settle_checkout')}
                onStartCheckin={() => startAuthFlow('checkin')}
              />
            ) : (
              <ReservationTabPanel
                isMaintenance={isMaintenance}
                isBlocked={isBlocked}
                isOccupied={isOccupied}
                hasSavedReservation={hasSavedReservation}
                pendingConvertReservation={pendingConvertReservation}
                busy={busy}
                resFromDate={resFromDate}
                resToDate={resToDate}
                resCustomerName={resCustomerName}
                resPhone={resPhone}
                resGuestsCount={resGuestsCount}
                resPrice={resPrice}
                resDeposit={resDeposit}
                resPaymentMethod={resPaymentMethod}
                resAutoHint={resAutoHint}
                resNights={resNights}
                resTotal={resTotal}
                resDepositNum={resDepositNum}
                resRemaining={resRemaining}
                inlineErrors={resInlineErrors}
                onFromDateChange={handleResFromDateChange}
                onToDateChange={handleResToDateChange}
                onCustomerNameChange={handleResNameChange}
                onPhoneChange={handleResPhoneChange}
                onGuestsCountChange={setResGuestsCount}
                onPriceChange={setResPrice}
                onDepositChange={setResDeposit}
                onPaymentMethodChange={setResPaymentMethod}
                onQuickSaveResEdit={handleQuickSaveResEdit}
                onConvertToStay={handleConvertResToStay}
                onStartConfirmReservation={() => startAuthFlow('reservation')}
                onOpenSendInvoice={handleOpenReservationNoticePreview}
                onOpenCancelModal={() => setShowCancelResModal(true)}
              />
            )}
          </div>

          {/* Calm Footer */}
          <div className="px-4 sm:px-5 py-2 border-t border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] flex items-center justify-end shrink-0">
            <button
              type="button"
              onClick={requestClose}
              className="bg-transparent border-0 px-2 py-1 text-xs font-extrabold text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)] cursor-pointer"
            >
              {t.close}
            </button>
          </div>
        </div>
      </div>

      <RoomDetailSubModals
        room={room}
        brand={brand}
        employees={employees}
        docLang={docLang}
        onDocLangChange={setDocLang}
        phone={phone}
        busy={busy}
        showReceiptModal={showReceiptModal}
        receiptSerial={receiptSerial}
        receiptRows={receiptRows}
        onCloseReceiptModal={() => setShowReceiptModal(false)}
        onPrint={onDirectPrint || onPrint}
        showDateConflictModal={showDateConflictModal}
        canTransferGuest={isOccupied && Boolean(onOpenTransferGuest)}
        canTransferReservation={hasSavedReservation && Boolean(onOpenTransferReservation)}
        onTransferGuest={() => {
          setShowDateConflictModal(false);
          onOpenTransferGuest?.(room.rowIndex);
        }}
        onTransferReservation={() => {
          setShowDateConflictModal(false);
          onOpenTransferReservation?.(room.rowIndex);
        }}
        onCloseDateConflict={() => setShowDateConflictModal(false)}
        onSkipDateConflict={() => {
          setShowDateConflictModal(false);
          if (conflictSource === 'quick_edit') {
            void executeQuickSaveGuestEdit();
          } else if (conflictSource === 'res_quick_edit') {
            void executeQuickSaveResEdit();
          } else if (conflictSource === 'reservation') {
            setAuthPass('');
            setAuthAction('reservation');
          } else {
            setAuthPass('');
            setAuthAction('checkin');
          }
        }}
        showExtendPayModal={showExtendPayModal}
        pendingExtendPayAmount={pendingExtendPayAmount}
        onCloseExtendPay={() => {
          setShowExtendPayModal(false);
          setPendingExtendPayAmount(0);
        }}
        onExtendPayNow={() => {
          setShowExtendPayModal(false);
          setAuthPass('');
          setAuthAction('extend_pay');
        }}
        onExtendPayLater={() => {
          setShowExtendPayModal(false);
          setPendingExtendPayAmount(0);
          setAuthPass('');
          setAuthAction('checkin');
        }}
        authAction={authAction}
        authUser={activeAuthActor}
        authPass={authPass}
        hideAccountSelect={Boolean(currentUser)}
        authAttemptStatus={authAttemptStatus}
        onAuthUserChange={setAuthUser}
        onAuthPassChange={setAuthPass}
        onCloseAuthModal={() => {
          setAuthAction(null);
          setPendingExtendPayAmount(0);
        }}
        onSubmitAuth={handleConfirmActor}
        showAskInvoiceModal={showAskInvoiceModal}
        onCloseAskInvoiceModal={() => {
          setShowAskInvoiceModal(false);
          setPendingResTicket('');
        }}
        onFinalizeReservation={(sendInvoice) => {
          void handleFinalizeReservation(sendInvoice);
        }}
        showPrintChoiceModal={showPrintChoiceModal}
        checkoutSerial={checkoutSerial}
        checkoutLatePenalty={checkoutLatePenalty}
        checkoutFines={checkoutFines}
        checkoutInvoiceRows={checkoutInvoiceRows}
        onCheckoutLatePenaltyChange={setCheckoutLatePenalty}
        onCheckoutFinesChange={setCheckoutFines}
        onClosePrintChoiceModal={() => {
          setShowPrintChoiceModal(false);
          setPendingCheckoutTicket('');
        }}
        onFinalizeCheckout={(mode) => {
          void handleFinalizeCheckout(mode);
        }}
        showCancelResModal={showCancelResModal}
        onCloseCancelResModal={() => setShowCancelResModal(false)}
        onConfirmCancelReservation={() => {
          void handleCancelReservation();
        }}
        showUnsavedModal={showUnsavedModal}
        onContinueWorking={() => setShowUnsavedModal(false)}
        onDiscardAndClose={() => {
          setShowUnsavedModal(false);
          onClose();
        }}
      />
    </>
  );
};
